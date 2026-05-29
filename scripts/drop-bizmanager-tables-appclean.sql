/*
  Drops the BizManager EF Core tables that were created inside the legacy AppClean database.

  IMPORTANT:
  - Back up AppClean before running this script.
  - Run this against AppClean only.
  - This intentionally does not drop legacy tables such as USERS, TCustomer, TContract,
    TProject, TDataForSEO_Keyword, TEmployee, TSEO_*, or TLog_Web.
*/

USE [AppClean];
GO

BEGIN TRANSACTION;

BEGIN TRY
    IF OBJECT_ID(N'[dbo].[AuditLogs]', N'U') IS NOT NULL DROP TABLE [dbo].[AuditLogs];
    IF OBJECT_ID(N'[dbo].[CustomerActivities]', N'U') IS NOT NULL DROP TABLE [dbo].[CustomerActivities];
    IF OBJECT_ID(N'[dbo].[CustomerContacts]', N'U') IS NOT NULL DROP TABLE [dbo].[CustomerContacts];
    IF OBJECT_ID(N'[dbo].[FileAttachments]', N'U') IS NOT NULL DROP TABLE [dbo].[FileAttachments];
    IF OBJECT_ID(N'[dbo].[Notifications]', N'U') IS NOT NULL DROP TABLE [dbo].[Notifications];
    IF OBJECT_ID(N'[dbo].[Permissions]', N'U') IS NOT NULL DROP TABLE [dbo].[Permissions];
    IF OBJECT_ID(N'[dbo].[ProjectTasks]', N'U') IS NOT NULL DROP TABLE [dbo].[ProjectTasks];
    IF OBJECT_ID(N'[dbo].[RefreshTokens]', N'U') IS NOT NULL DROP TABLE [dbo].[RefreshTokens];
    IF OBJECT_ID(N'[dbo].[ReportSendHistories]', N'U') IS NOT NULL DROP TABLE [dbo].[ReportSendHistories];
    IF OBJECT_ID(N'[dbo].[SeoArticles]', N'U') IS NOT NULL DROP TABLE [dbo].[SeoArticles];
    IF OBJECT_ID(N'[dbo].[SeoKeywordRankings]', N'U') IS NOT NULL DROP TABLE [dbo].[SeoKeywordRankings];
    IF OBJECT_ID(N'[dbo].[SeoLogs]', N'U') IS NOT NULL DROP TABLE [dbo].[SeoLogs];
    IF OBJECT_ID(N'[dbo].[SupportTicketComments]', N'U') IS NOT NULL DROP TABLE [dbo].[SupportTicketComments];
    IF OBJECT_ID(N'[dbo].[SystemSettings]', N'U') IS NOT NULL DROP TABLE [dbo].[SystemSettings];
    IF OBJECT_ID(N'[dbo].[Projects]', N'U') IS NOT NULL DROP TABLE [dbo].[Projects];
    IF OBJECT_ID(N'[dbo].[SeoKeywords]', N'U') IS NOT NULL DROP TABLE [dbo].[SeoKeywords];
    IF OBJECT_ID(N'[dbo].[SupportTickets]', N'U') IS NOT NULL DROP TABLE [dbo].[SupportTickets];
    IF OBJECT_ID(N'[dbo].[Contracts]', N'U') IS NOT NULL DROP TABLE [dbo].[Contracts];
    IF OBJECT_ID(N'[dbo].[SeoCategories]', N'U') IS NOT NULL DROP TABLE [dbo].[SeoCategories];
    IF OBJECT_ID(N'[dbo].[ContractTypes]', N'U') IS NOT NULL DROP TABLE [dbo].[ContractTypes];
    IF OBJECT_ID(N'[dbo].[SubTerritories]', N'U') IS NOT NULL DROP TABLE [dbo].[SubTerritories];
    IF OBJECT_ID(N'[dbo].[Territories]', N'U') IS NOT NULL DROP TABLE [dbo].[Territories];
    IF OBJECT_ID(N'[dbo].[Regions]', N'U') IS NOT NULL DROP TABLE [dbo].[Regions];
    IF OBJECT_ID(N'[dbo].[BaseCodeGroups]', N'U') IS NOT NULL DROP TABLE [dbo].[BaseCodeGroups];
    IF OBJECT_ID(N'[dbo].[Customers]', N'U') IS NOT NULL DROP TABLE [dbo].[Customers];
    IF OBJECT_ID(N'[dbo].[BaseCodes]', N'U') IS NOT NULL DROP TABLE [dbo].[BaseCodes];
    IF OBJECT_ID(N'[dbo].[Employees]', N'U') IS NOT NULL DROP TABLE [dbo].[Employees];
    IF OBJECT_ID(N'[dbo].[Areas]', N'U') IS NOT NULL DROP TABLE [dbo].[Areas];
    IF OBJECT_ID(N'[dbo].[BM_Users]', N'U') IS NOT NULL DROP TABLE [dbo].[BM_Users];
    IF OBJECT_ID(N'[dbo].[Roles]', N'U') IS NOT NULL DROP TABLE [dbo].[Roles];

    IF OBJECT_ID(N'[dbo].[__EFMigrationsHistory]', N'U') IS NOT NULL
    BEGIN
        DELETE FROM [dbo].[__EFMigrationsHistory]
        WHERE [MigrationId] IN (
            N'20260529063301_InitialBizManagerTables',
            N'20260529064210_AddLegacyProjectIdToTask',
            N'20260529064514_MakeProjectIdNullable'
        );

        IF NOT EXISTS (SELECT 1 FROM [dbo].[__EFMigrationsHistory])
            DROP TABLE [dbo].[__EFMigrationsHistory];
    END

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
