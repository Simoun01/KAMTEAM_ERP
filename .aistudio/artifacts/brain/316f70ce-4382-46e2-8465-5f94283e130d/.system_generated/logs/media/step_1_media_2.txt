-- ============================================================================
-- Database: ERP_num2020 (MariaDB / MySQL Compatible)
-- Description: Main Users Table + CEO Dashboard (5 Chief Pillars -> 1 Funnel)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `ERP_num2020`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `ERP_num2020`;

-- ============================================================================
-- 1. Users Table (users_tb1) - Primary Table
-- ============================================================================
CREATE TABLE IF NOT EXISTS `users_tb1` (
    `Uid1`         INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uname1`       VARCHAR(50)  NOT NULL UNIQUE,
    `Upass1`       VARCHAR(255) NOT NULL,
    `Unamefull1`   VARCHAR(150) NOT NULL,
    `Utype1`       VARCHAR(50)  NOT NULL,
    `Ustats1`      VARCHAR(20)  NOT NULL DEFAULT 'Active',
    `Uemail1`      VARCHAR(100) NULL,
    `Ulocation1`   VARCHAR(100) NULL,
    `Upermission1` TEXT         NULL,
    `Udate1`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- PILLAR 1: CGO (Chief Growth Officer) -> cgo_tb1
-- ============================================================================
CREATE TABLE IF NOT EXISTS `cgo_tb1` (
    `CGOid1`            INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`              INT NOT NULL,
    `Period1`           VARCHAR(20)    NOT NULL,
    `NetNewRev1`        DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `PipelineRatio1`    DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `WinRatePct1`       DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `AvgDealCycleDays1` INT            NOT NULL DEFAULT 0,
    `CAC1`              DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `LtvCacRatio1`      DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `CacPaybackMonths1` INT            NOT NULL DEFAULT 0,
    `NRRPct1`           DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `GrossChurnPct1`    DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `ExpansionRev1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `TopSegment1`       VARCHAR(100)   NULL,
    `InboundPct1`       DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `OutboundPct1`      DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `CGOdate1`          DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_cgo_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- PILLAR 2: COO (Chief Operating Officer) -> coo_tb1
-- ============================================================================
CREATE TABLE IF NOT EXISTS `coo_tb1` (
    `COOid1`            INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`              INT NOT NULL,
    `Period1`           VARCHAR(20)    NOT NULL,
    `OTDPct1`           DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `OrderCycleDays1`   DECIMAL(6, 2)  NOT NULL DEFAULT 0.00,
    `BacklogAgingDays1` INT            NOT NULL DEFAULT 0,
    `UtilizationPct1`   DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `OutputPerEmp1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `CapacityVsDemand1` DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `DefectRatePct1`    DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `TicketVolume1`     INT            NOT NULL DEFAULT 0,
    `FCRPct1`           DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `CSATScore1`        DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `InventoryTurn1`    DECIMAL(6, 2)  NOT NULL DEFAULT 0.00,
    `LeadTimeVarDays1`  DECIMAL(6, 2)  NOT NULL DEFAULT 0.00,
    `VendorRiskAlerts1` INT            NOT NULL DEFAULT 0,
    `COOdate1`          DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_coo_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- PILLAR 3: CFO (Chief Financial Officer) -> cfo_tb1
-- ============================================================================
CREATE TABLE IF NOT EXISTS `cfo_tb1` (
    `CFOid1`            INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`              INT NOT NULL,
    `Period1`           VARCHAR(20)    NOT NULL,
    `CashOnHand1`       DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `MonthlyNetBurn1`   DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `RunwayMonths1`     DECIMAL(5, 1)  NOT NULL DEFAULT 0.0,
    `FreeCashFlow1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `GrossMarginPct1`   DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `OpMarginPct1`      DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `EBITDA1`           DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `BudgetVarPct1`     DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `ARAgingTotal1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `DSODays1`          INT            NOT NULL DEFAULT 0,
    `APScheduleTotal1`  DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `ForecastBest1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `ForecastBase1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `ForecastWorst1`    DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `CFOdate1`          DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_cfo_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- PILLAR 4: CHRO (Chief Human Resources Officer) -> chro_tb1
-- ============================================================================
CREATE TABLE IF NOT EXISTS `chro_tb1` (
    `CHROid1`            INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`               INT NOT NULL,
    `Period1`            VARCHAR(20)    NOT NULL,
    `ActualHeadcount1`   INT            NOT NULL DEFAULT 0,
    `PlannedHeadcount1`  INT            NOT NULL DEFAULT 0,
    `TimeToFillDays1`    INT            NOT NULL DEFAULT 0,
    `OfferAcceptPct1`    DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `RegretTurnoverPct1` DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `Attrition90DayPct1` DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `DeptTurnoverPct1`   DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `RevPerEmployee1`    DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `PayrollToRevPct1`   DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `OvertimeAlertCnt1`  INT            NOT NULL DEFAULT 0,
    `ENPSScore1`         INT            NOT NULL DEFAULT 0,
    `SuccessionCovPct1`  DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `CHROdate1`          DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_chro_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- PILLAR 5: CTO (Chief Technology Officer) -> cto_tb1
-- ============================================================================
CREATE TABLE IF NOT EXISTS `cto_tb1` (
    `CTOid1`             INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`               INT NOT NULL,
    `Period1`            VARCHAR(20)    NOT NULL,
    `AvailabilityPct1`   DECIMAL(6, 3)  NOT NULL DEFAULT 99.900,
    `CriticalIncidents1` INT            NOT NULL DEFAULT 0,
    `MTTRMinutes1`       INT            NOT NULL DEFAULT 0,
    `SprintVelocity1`    INT            NOT NULL DEFAULT 0,
    `OnTimeFeaturePct1`  DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `TechDebtRatioPct1`  DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `OpenCritVulns1`     INT            NOT NULL DEFAULT 0,
    `AuditPassPct1`      DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `ComplianceStats1`   VARCHAR(50)    NOT NULL DEFAULT 'Compliant',
    `CloudSpend1`        DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `CloudBudgetVarPct1` DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `CostPerUser1`       DECIMAL(10, 4) NOT NULL DEFAULT 0.0000,
    `AIComputeSpend1`    DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `CTOdate1`           DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_cto_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- CEO EXECUTIVE FUNNEL VIEW (Combines all 5 Pillars by Period1)
-- ============================================================================
CREATE OR REPLACE VIEW `vw_ceo_dashboard1` AS
SELECT 
    f.`Period1`,
    -- Growth Funnel (CGO)
    g.`NetNewRev1`,
    g.`PipelineRatio1`,
    g.`WinRatePct1`,
    g.`LtvCacRatio1`,
    g.`NRRPct1`,
    -- Operations Funnel (COO)
    o.`OTDPct1`,
    o.`UtilizationPct1`,
    o.`CSATScore1`,
    o.`VendorRiskAlerts1`,
    -- Finance Funnel (CFO)
    f.`CashOnHand1`,
    f.`RunwayMonths1`,
    f.`GrossMarginPct1`,
    f.`EBITDA1`,
    f.`ForecastBase1`,
    -- People Funnel (CHRO)
    h.`ActualHeadcount1`,
    h.`PlannedHeadcount1`,
    h.`RegretTurnoverPct1`,
    h.`RevPerEmployee1`,
    h.`ENPSScore1`,
    -- Tech Funnel (CTO)
    t.`AvailabilityPct1`,
    t.`CriticalIncidents1`,
    t.`OnTimeFeaturePct1`,
    t.`OpenCritVulns1`,
    t.`CloudSpend1`
FROM `cfo_tb1` f
LEFT JOIN `cgo_tb1`  g ON f.`Period1` = g.`Period1`
LEFT JOIN `coo_tb1`  o ON f.`Period1` = o.`Period1`
LEFT JOIN `chro_tb1` h ON f.`Period1` = h.`Period1`
LEFT JOIN `cto_tb1`  t ON f.`Period1` = t.`Period1`;