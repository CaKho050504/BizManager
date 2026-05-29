USE [AppClean];
GO

-- Drop only tables created by the BizManager EF schema.
-- This intentionally keeps AppClean legacy tables such as USERS, TCustomer,
-- TContract, TProject, TDataForSEO_Keyword, and TEmployee.

DROP TABLE IF EXISTS [FileAttachments];
DROP TABLE IF EXISTS [AuditLogs];
DROP TABLE IF EXISTS [ReportSendHistories];
DROP TABLE IF EXISTS [RefreshTokens];
DROP TABLE IF EXISTS [Notifications];
DROP TABLE IF EXISTS [SupportTicketComments];
DROP TABLE IF EXISTS [SupportTickets];
DROP TABLE IF EXISTS [ProjectTasks];
DROP TABLE IF EXISTS [Projects];
DROP TABLE IF EXISTS [SeoLogs];
DROP TABLE IF EXISTS [SeoArticles];
DROP TABLE IF EXISTS [SeoKeywordRankings];
DROP TABLE IF EXISTS [SeoKeywords];
DROP TABLE IF EXISTS [SeoCategories];
DROP TABLE IF EXISTS [CustomerActivities];
DROP TABLE IF EXISTS [Contracts];
DROP TABLE IF EXISTS [ContractTypes];
DROP TABLE IF EXISTS [CustomerContacts];
DROP TABLE IF EXISTS [Employees];
DROP TABLE IF EXISTS [BM_Users];
DROP TABLE IF EXISTS [Permissions];
DROP TABLE IF EXISTS [Roles];
DROP TABLE IF EXISTS [Customers];
DROP TABLE IF EXISTS [Areas];
DROP TABLE IF EXISTS [SubTerritories];
DROP TABLE IF EXISTS [Territories];
DROP TABLE IF EXISTS [Regions];
DROP TABLE IF EXISTS [BaseCodes];
DROP TABLE IF EXISTS [BaseCodeGroups];
DROP TABLE IF EXISTS [SystemSettings];

DELETE FROM [__EFMigrationsHistory]
WHERE [MigrationId] LIKE '%InitialCreate%'
   OR [MigrationId] LIKE '%AddExtendedTables%'
   OR [MigrationId] LIKE '%AddContractSignatureUrl%'
   OR [MigrationId] LIKE '%AddReportSendHistory%'
   OR [MigrationId] LIKE '%AddProjectsAndTickets%';
GO
