using System.Security.Cryptography;
using System.Text;
using BizManager.Domain.Authorization;
using BizManager.Domain.Entities;
using BizManager.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace BizManager.Infrastructure.Data;

public static class DataSeeder
{
    public static async Task SeedAsync(AppDbContext db)
    {
        await SeedRolesAsync(db);
        await SeedUsersAsync(db);
        await SeedBaseCodesAsync(db);
        await SeedContractTypesAsync(db);
        await SeedTerritoriesAsync(db);
        await SeedSeoCategoriesAsync(db);
        await SeedSystemSettingsAsync(db);
        await SeedEmployeesAsync(db);
        await SeedSeoKeywordsAsync(db);
        await SeedCustomersAsync(db);
        await SeedContractsAsync(db);
        await SeedSeoArticlesAsync(db);
        await SeedCustomerActivitiesAsync(db);
        await SeedNotificationsAsync(db);
    }

    // ── Helpers ─────────────────────────────────────────────────────────────
    private static DateTime Ago(int months = 0, int days = 0) =>
        DateTime.UtcNow.AddMonths(-months).AddDays(-days);

    private static string HashPassword(string password)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(password));
        return Convert.ToHexString(bytes).ToLower();
    }

    // ── Roles & Permissions ─────────────────────────────────────────────────
    private static async Task SeedRolesAsync(AppDbContext db)
    {
        var actions = PermissionCatalog.AllActionCodes;

        if (await db.Roles.AnyAsync())
        {
            await EnsureRolePermissionsAsync(db, "Admin", actions);
            await EnsureRolePermissionsAsync(db, "Manager", actions.Where(a => !a.StartsWith("admin.") && !a.StartsWith("audit.")));
            await EnsureRolePermissionsAsync(db, "Staff", [
                "dashboard.view",
                "customer.view", "customer.create", "customer.edit",
                "contract.view", "contract.create",
                "seo.keyword.view",
                "seo.article.view",
                "report.view",
            ]);
            return;
        }

        db.Roles.AddRange(
            new Role
            {
                Id = Guid.Parse("00000000-0000-0000-0000-000000000001"),
                Name = "Admin", Description = "Toàn quyền hệ thống", CreatedBy = "system",
                Permissions = actions.Select(a => new Permission { ActionCode = a, IsAllowed = true, CreatedBy = "system" }).ToList()
            },
            new Role
            {
                Id = Guid.Parse("00000000-0000-0000-0000-000000000002"),
                Name = "Manager", Description = "Quản lý", CreatedBy = "system",
                Permissions = actions.Where(a => !a.StartsWith("admin.") && !a.StartsWith("audit."))
                    .Select(a => new Permission { ActionCode = a, IsAllowed = true, CreatedBy = "system" }).ToList()
            },
            new Role
            {
                Id = Guid.Parse("00000000-0000-0000-0000-000000000003"),
                Name = "Staff", Description = "Nhân viên", CreatedBy = "system",
                Permissions = new[] { "dashboard.view", "customer.view", "customer.create", "customer.edit", "contract.view", "contract.create", "seo.keyword.view", "seo.article.view", "report.view" }
                    .Select(a => new Permission { ActionCode = a, IsAllowed = true, CreatedBy = "system" }).ToList()
            });
        await db.SaveChangesAsync();
    }

    private static async Task EnsureRolePermissionsAsync(AppDbContext db, string roleName, IEnumerable<string> actionCodes)
    {
        var role = await db.Roles.FirstOrDefaultAsync(r => r.Name == roleName);
        if (role is null) return;

        var desired = actionCodes.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var existing = await db.Permissions
            .IgnoreQueryFilters()
            .Where(p => p.RoleId == role.Id)
            .ToListAsync();
        var existingCodes = existing.Select(p => p.ActionCode).ToHashSet(StringComparer.OrdinalIgnoreCase);

        foreach (var permission in existing.Where(p => desired.Contains(p.ActionCode)))
        {
            permission.IsAllowed = true;
            permission.IsDeleted = false;
            permission.ModifiedAt = DateTime.UtcNow;
            permission.ModifiedBy = "system";
        }

        foreach (var actionCode in desired.Where(a => !existingCodes.Contains(a)))
        {
            db.Permissions.Add(new Permission
            {
                RoleId = role.Id,
                ActionCode = actionCode,
                IsAllowed = true,
                CreatedBy = "system"
            });
        }

        await db.SaveChangesAsync();
    }

    // ── Users ────────────────────────────────────────────────────────────────
    private static async Task SeedUsersAsync(AppDbContext db)
    {
        if (await db.Users.AnyAsync()) return;

        var adminRole = await db.Roles.FirstAsync(r => r.Name == "Admin");
        var managerRole = await db.Roles.FirstAsync(r => r.Name == "Manager");
        var staffRole = await db.Roles.FirstAsync(r => r.Name == "Staff");

        db.Users.AddRange(
            new User
            {
                Id = Guid.Parse("00000000-0000-0000-0001-000000000001"),
                Username = "admin", PasswordHash = HashPassword("Admin@123"),
                Email = "admin@bizmanager.vn", FullName = "Quản trị viên",
                Status = UserStatus.Active, RoleId = adminRole.Id, CreatedBy = "system",
                CreatedAt = Ago(12),
            },
            new User
            {
                Id = Guid.Parse("00000000-0000-0000-0001-000000000002"),
                Username = "manager01", PasswordHash = HashPassword("Manager@123"),
                Email = "nguyen.van.an@bizmanager.vn", FullName = "Nguyễn Văn An",
                Department = "Kinh doanh", Position = "Trưởng phòng",
                Status = UserStatus.Active, RoleId = managerRole.Id, CreatedBy = "system",
                CreatedAt = Ago(10),
            },
            new User
            {
                Id = Guid.Parse("00000000-0000-0000-0001-000000000003"),
                Username = "staff01", PasswordHash = HashPassword("Staff@123"),
                Email = "tran.thi.mai@bizmanager.vn", FullName = "Trần Thị Mai",
                Department = "Kinh doanh", Position = "Nhân viên",
                Status = UserStatus.Active, RoleId = staffRole.Id, CreatedBy = "system",
                CreatedAt = Ago(8),
            });
        await db.SaveChangesAsync();
    }

    // ── Contract Types ───────────────────────────────────────────────────────
    private static async Task SeedContractTypesAsync(AppDbContext db)
    {
        if (await db.ContractTypes.AnyAsync()) return;

        db.ContractTypes.AddRange(
            new ContractType { Name = "Hợp đồng dịch vụ",  Description = "Cung cấp dịch vụ",       CreatedBy = "system" },
            new ContractType { Name = "Hợp đồng mua bán",  Description = "Mua bán hàng hóa",       CreatedBy = "system" },
            new ContractType { Name = "Hợp đồng đại lý",   Description = "Phân phối đại lý",       CreatedBy = "system" },
            new ContractType { Name = "Hợp đồng tư vấn",   Description = "Tư vấn chuyên môn",      CreatedBy = "system" },
            new ContractType { Name = "Hợp đồng bảo trì",  Description = "Bảo trì, bảo dưỡng",     CreatedBy = "system" });
        await db.SaveChangesAsync();
    }

    // ── Territories ──────────────────────────────────────────────────────────
    private static async Task SeedTerritoriesAsync(AppDbContext db)
    {
        if (await db.Regions.AnyAsync()) return;

        var mb = new Region { Code = "MB", Name = "Miền Bắc", CreatedBy = "system" };
        var mt = new Region { Code = "MT", Name = "Miền Trung", CreatedBy = "system" };
        var mn = new Region { Code = "MN", Name = "Miền Nam", CreatedBy = "system" };

        mb.Territories.Add(new Territory
        {
            Code = "HN", Name = "Hà Nội", CreatedBy = "system",
            SubTerritories =
            [
                new SubTerritory { Code = "HN-NT", Name = "Hà Nội - Nội thành", CreatedBy = "system",
                    Areas = [ new Area { Code = "HN-HK", Name = "Hoàn Kiếm", CreatedBy = "system" }, new Area { Code = "HN-BD", Name = "Ba Đình", CreatedBy = "system" }, new Area { Code = "HN-DDA", Name = "Đống Đa", CreatedBy = "system" } ] },
                new SubTerritory { Code = "HN-NG", Name = "Hà Nội - Ngoại thành", CreatedBy = "system",
                    Areas = [ new Area { Code = "HN-GV", Name = "Gia Lâm", CreatedBy = "system" }, new Area { Code = "HN-TL", Name = "Thanh Liệt", CreatedBy = "system" } ] },
            ]
        });
        mb.Territories.Add(new Territory
        {
            Code = "HP", Name = "Hải Phòng", CreatedBy = "system",
            SubTerritories = [ new SubTerritory { Code = "HP-NT", Name = "Hải Phòng - Nội thành", CreatedBy = "system",
                Areas = [ new Area { Code = "HP-NG", Name = "Ngô Quyền", CreatedBy = "system" }, new Area { Code = "HP-LB", Name = "Lê Chân", CreatedBy = "system" } ] } ]
        });
        mt.Territories.Add(new Territory
        {
            Code = "DN", Name = "Đà Nẵng", CreatedBy = "system",
            SubTerritories = [ new SubTerritory { Code = "DN-NT", Name = "Đà Nẵng - Nội thành", CreatedBy = "system",
                Areas = [ new Area { Code = "DN-HC", Name = "Hải Châu", CreatedBy = "system" }, new Area { Code = "DN-TK", Name = "Thanh Khê", CreatedBy = "system" } ] } ]
        });
        mn.Territories.Add(new Territory
        {
            Code = "HCM", Name = "TP. Hồ Chí Minh", CreatedBy = "system",
            SubTerritories =
            [
                new SubTerritory { Code = "HCM-Q1", Name = "HCM - Q1-Q3", CreatedBy = "system",
                    Areas = [ new Area { Code = "HCM-Q1A", Name = "Quận 1", CreatedBy = "system" }, new Area { Code = "HCM-Q3A", Name = "Quận 3", CreatedBy = "system" }, new Area { Code = "HCM-BT", Name = "Bình Thạnh", CreatedBy = "system" } ] },
                new SubTerritory { Code = "HCM-TN", Name = "HCM - Tây Nam", CreatedBy = "system",
                    Areas = [ new Area { Code = "HCM-Q7A", Name = "Quận 7", CreatedBy = "system" }, new Area { Code = "HCM-Q8A", Name = "Quận 8", CreatedBy = "system" } ] },
            ]
        });
        mn.Territories.Add(new Territory
        {
            Code = "CT", Name = "Cần Thơ", CreatedBy = "system",
            SubTerritories = [ new SubTerritory { Code = "CT-NT", Name = "Cần Thơ - Nội ô", CreatedBy = "system",
                Areas = [ new Area { Code = "CT-NK", Name = "Ninh Kiều", CreatedBy = "system" }, new Area { Code = "CT-BT", Name = "Bình Thủy", CreatedBy = "system" } ] } ]
        });

        db.Regions.AddRange(mb, mt, mn);
        await db.SaveChangesAsync();
    }

    // ── SEO Categories ───────────────────────────────────────────────────────
    private static async Task SeedSeoCategoriesAsync(AppDbContext db)
    {
        if (await db.SeoCategories.AnyAsync()) return;

        db.SeoCategories.AddRange(
            new SeoCategory { Name = "Phụ kiện ô tô",  Slug = "phu-kien-o-to",  CreatedBy = "system" },
            new SeoCategory { Name = "Đèn xe hơi",     Slug = "den-xe-hoi",     CreatedBy = "system" },
            new SeoCategory { Name = "Mâm lốp xe",     Slug = "mam-lop-xe",     CreatedBy = "system" },
            new SeoCategory { Name = "Nội thất xe",    Slug = "noi-that-xe",    CreatedBy = "system" },
            new SeoCategory { Name = "Tin tức xe hơi", Slug = "tin-tuc-xe-hoi", CreatedBy = "system" });
        await db.SaveChangesAsync();
    }

    // ── BaseCodes ────────────────────────────────────────────────────────────
    private static async Task SeedBaseCodesAsync(AppDbContext db)
    {
        if (await db.BaseCodeGroups.AnyAsync()) return;

        db.BaseCodeGroups.AddRange(
            new BaseCodeGroup { Code = "CUSTOMER_TYPE", Name = "Loại khách hàng", IsSystem = true, CreatedBy = "system",
                BaseCodes = [
                    new BaseCode { Code = "ENTERPRISE", Name = "Doanh nghiệp",        SortOrder = 1, CreatedBy = "system" },
                    new BaseCode { Code = "SME",        Name = "SME / Vừa và nhỏ",    SortOrder = 2, IsDefault = true, CreatedBy = "system" },
                    new BaseCode { Code = "INDIVIDUAL", Name = "Cá nhân",             SortOrder = 3, CreatedBy = "system" },
                    new BaseCode { Code = "AGENCY",     Name = "Đại lý / Phân phối",  SortOrder = 4, CreatedBy = "system" },
                ] },
            new BaseCodeGroup { Code = "CUSTOMER_SOURCE", Name = "Nguồn khách hàng", IsSystem = true, CreatedBy = "system",
                BaseCodes = [
                    new BaseCode { Code = "WEBSITE",  Name = "Website",          SortOrder = 1, CreatedBy = "system" },
                    new BaseCode { Code = "REFERRAL", Name = "Giới thiệu",       SortOrder = 2, CreatedBy = "system" },
                    new BaseCode { Code = "COLD_CALL",Name = "Cold call",        SortOrder = 3, CreatedBy = "system" },
                    new BaseCode { Code = "SOCIAL",   Name = "Mạng xã hội",      SortOrder = 4, CreatedBy = "system" },
                    new BaseCode { Code = "EVENT",    Name = "Sự kiện / Hội chợ",SortOrder = 5, CreatedBy = "system" },
                    new BaseCode { Code = "OTHER",    Name = "Khác",             SortOrder = 99, CreatedBy = "system" },
                ] },
            new BaseCodeGroup { Code = "INDUSTRY", Name = "Ngành nghề", IsSystem = true, CreatedBy = "system",
                BaseCodes = [
                    new BaseCode { Code = "AUTO",        Name = "Ô tô / Xe máy",       SortOrder = 1, CreatedBy = "system" },
                    new BaseCode { Code = "IT",          Name = "Công nghệ thông tin",  SortOrder = 2, CreatedBy = "system" },
                    new BaseCode { Code = "RETAIL",      Name = "Bán lẻ / Thương mại",  SortOrder = 3, CreatedBy = "system" },
                    new BaseCode { Code = "MANUFACTURE", Name = "Sản xuất",             SortOrder = 4, CreatedBy = "system" },
                    new BaseCode { Code = "LOGISTICS",   Name = "Vận tải / Logistics",  SortOrder = 5, CreatedBy = "system" },
                    new BaseCode { Code = "FINANCE",     Name = "Tài chính / Ngân hàng",SortOrder = 6, CreatedBy = "system" },
                    new BaseCode { Code = "OTHER",       Name = "Khác",                 SortOrder = 99, CreatedBy = "system" },
                ] },
            new BaseCodeGroup { Code = "ACTIVITY_TYPE", Name = "Loại hoạt động CRM", IsSystem = true, CreatedBy = "system",
                BaseCodes = [
                    new BaseCode { Code = "CALL",     Name = "Gọi điện",      SortOrder = 1, CreatedBy = "system" },
                    new BaseCode { Code = "MEETING",  Name = "Gặp mặt",      SortOrder = 2, CreatedBy = "system" },
                    new BaseCode { Code = "EMAIL",    Name = "Email",         SortOrder = 3, CreatedBy = "system" },
                    new BaseCode { Code = "DEMO",     Name = "Demo sản phẩm",SortOrder = 4, CreatedBy = "system" },
                    new BaseCode { Code = "PROPOSAL", Name = "Gửi đề xuất",  SortOrder = 5, CreatedBy = "system" },
                    new BaseCode { Code = "FOLLOWUP", Name = "Follow-up",    SortOrder = 6, CreatedBy = "system" },
                    new BaseCode { Code = "NOTE",     Name = "Ghi chú",      SortOrder = 7, CreatedBy = "system" },
                ] },
            new BaseCodeGroup { Code = "GENDER", Name = "Giới tính", IsSystem = true, CreatedBy = "system",
                BaseCodes = [
                    new BaseCode { Code = "MALE",   Name = "Nam",  SortOrder = 1, CreatedBy = "system" },
                    new BaseCode { Code = "FEMALE", Name = "Nữ",   SortOrder = 2, CreatedBy = "system" },
                    new BaseCode { Code = "OTHER",  Name = "Khác", SortOrder = 3, CreatedBy = "system" },
                ] },
            new BaseCodeGroup { Code = "NOTIFICATION_TYPE", Name = "Loại thông báo", IsSystem = true, CreatedBy = "system",
                BaseCodes = [
                    new BaseCode { Code = "INFO",    Name = "Thông tin", SortOrder = 1, CreatedBy = "system" },
                    new BaseCode { Code = "WARNING", Name = "Cảnh báo",  SortOrder = 2, CreatedBy = "system" },
                    new BaseCode { Code = "SUCCESS", Name = "Thành công",SortOrder = 3, CreatedBy = "system" },
                    new BaseCode { Code = "ERROR",   Name = "Lỗi",       SortOrder = 4, CreatedBy = "system" },
                ] });
        await db.SaveChangesAsync();
    }

    // ── System Settings ──────────────────────────────────────────────────────
    private static async Task SeedSystemSettingsAsync(AppDbContext db)
    {
        if (await db.SystemSettings.AnyAsync()) return;

        db.SystemSettings.AddRange(
            new SystemSetting { Key = "App.Name",     Value = "BizManager", Group = "General", IsPublic = true,  Description = "Tên ứng dụng",           CreatedBy = "system" },
            new SystemSetting { Key = "App.Version",  Value = "1.0.0",      Group = "General", IsPublic = true,  Description = "Phiên bản",               CreatedBy = "system" },
            new SystemSetting { Key = "App.Language", Value = "vi-VN",      Group = "General", IsPublic = true,  Description = "Ngôn ngữ mặc định",       CreatedBy = "system" },
            new SystemSetting { Key = "App.Currency", Value = "VND",        Group = "General", IsPublic = true,  Description = "Đơn vị tiền tệ",          CreatedBy = "system" },
            new SystemSetting { Key = "Email.SmtpHost",    Value = "",      Group = "Email",   Description = "SMTP host",                CreatedBy = "system" },
            new SystemSetting { Key = "Email.SmtpPort",    Value = "587",   Group = "Email",   Description = "SMTP port",                CreatedBy = "system" },
            new SystemSetting { Key = "SEO.ArticleMinWords", Value = "800", Group = "SEO",     Description = "Số từ tối thiểu mỗi bài", CreatedBy = "system" },
            new SystemSetting { Key = "SEO.ArticleMaxWords", Value = "1500",Group = "SEO",     Description = "Số từ tối đa mỗi bài",    CreatedBy = "system" },
            new SystemSetting { Key = "Upload.MaxFileSizeMB", Value = "20", Group = "Upload",  Description = "Kích thước file tối đa",  CreatedBy = "system" });
        await db.SaveChangesAsync();
    }

    // ── Employees ────────────────────────────────────────────────────────────
    private static async Task SeedEmployeesAsync(AppDbContext db)
    {
        if (await db.Employees.AnyAsync()) return;

        var hcmQ1Area = await db.Areas.FirstOrDefaultAsync(a => a.Code == "HCM-Q1A");
        var hnHkArea  = await db.Areas.FirstOrDefaultAsync(a => a.Code == "HN-HK");
        var dnHcArea  = await db.Areas.FirstOrDefaultAsync(a => a.Code == "DN-HC");

        db.Employees.AddRange(
            new Employee
            {
                Code = "NV001", FullName = "Nguyễn Văn An", Gender = "MALE",
                Phone = "0901234501", Email = "nv.an@bizmanager.vn",
                Position = "Trưởng phòng kinh doanh", Department = "Kinh doanh",
                Birthday = new DateTime(1988, 5, 15, 0, 0, 0, DateTimeKind.Utc),
                HireDate = Ago(24), IsActive = true, AreaId = hcmQ1Area?.Id, CreatedBy = "system",
                CreatedAt = Ago(24),
            },
            new Employee
            {
                Code = "NV002", FullName = "Trần Thị Mai", Gender = "FEMALE",
                Phone = "0901234502", Email = "tt.mai@bizmanager.vn",
                Position = "Chuyên viên kinh doanh", Department = "Kinh doanh",
                Birthday = new DateTime(1993, 8, 22, 0, 0, 0, DateTimeKind.Utc),
                HireDate = Ago(18), IsActive = true, AreaId = hcmQ1Area?.Id, CreatedBy = "system",
                CreatedAt = Ago(18),
            },
            new Employee
            {
                Code = "NV003", FullName = "Lê Hoàng Nam", Gender = "MALE",
                Phone = "0901234503", Email = "lh.nam@bizmanager.vn",
                Position = "Chuyên viên SEO", Department = "Marketing",
                Birthday = new DateTime(1995, 3, 10, 0, 0, 0, DateTimeKind.Utc),
                HireDate = Ago(12), IsActive = true, AreaId = hnHkArea?.Id, CreatedBy = "system",
                CreatedAt = Ago(12),
            },
            new Employee
            {
                Code = "NV004", FullName = "Phạm Thị Lan", Gender = "FEMALE",
                Phone = "0901234504", Email = "pt.lan@bizmanager.vn",
                Position = "Nhân viên kinh doanh", Department = "Kinh doanh",
                Birthday = new DateTime(1996, 11, 30, 0, 0, 0, DateTimeKind.Utc),
                HireDate = Ago(8), IsActive = true, AreaId = dnHcArea?.Id, CreatedBy = "system",
                CreatedAt = Ago(8),
            },
            new Employee
            {
                Code = "NV005", FullName = "Võ Minh Tuấn", Gender = "MALE",
                Phone = "0901234505", Email = "vm.tuan@bizmanager.vn",
                Position = "Trưởng nhóm SEO", Department = "Marketing",
                Birthday = new DateTime(1990, 7, 4, 0, 0, 0, DateTimeKind.Utc),
                HireDate = Ago(6), IsActive = true, AreaId = hcmQ1Area?.Id, CreatedBy = "system",
                CreatedAt = Ago(6),
            });
        await db.SaveChangesAsync();
    }

    // ── SEO Keywords + Ranking history ───────────────────────────────────────
    private static async Task SeedSeoKeywordsAsync(AppDbContext db)
    {
        if (await db.SeoKeywords.AnyAsync()) return;

        var cat1 = await db.SeoCategories.FirstOrDefaultAsync(c => c.Slug == "phu-kien-o-to");
        var cat2 = await db.SeoCategories.FirstOrDefaultAsync(c => c.Slug == "den-xe-hoi");
        var cat3 = await db.SeoCategories.FirstOrDefaultAsync(c => c.Slug == "mam-lop-xe");

        // keyword, rank, volume, category
        var keywordDefs = new[]
        {
            // Top 3
            ("ô tô độ",                  1,  2400, cat1?.Id, Ago(11)),
            ("mặt calang xe tải",        2,  1800, cat1?.Id, Ago(10)),
            ("đèn led ô tô",             3,  1600, cat2?.Id, Ago(9)),
            // Top 4-10
            ("calang hilux",             5,  1200, cat1?.Id, Ago(9)),
            ("vô lăng xpander",          7,   980, cat1?.Id, Ago(8)),
            ("phụ tùng xe tải",          9,   750, cat1?.Id, Ago(8)),
            // Top 11-20
            ("đèn hậu fortuner",        12,   620, cat2?.Id, Ago(7)),
            ("mâm xe mitsubishi",       15,   450, cat3?.Id, Ago(7)),
            ("phụ kiện xe bán tải",     18,   380, cat1?.Id, Ago(6)),
            // Top 21-50
            ("kính chiếu hậu xe hơi",   25,   290, cat1?.Id, Ago(6)),
            ("phuộc giảm xóc xe tải",   35,   220, cat1?.Id, Ago(5)),
            ("ắc quy xe tải 12v",       45,   180, cat1?.Id, Ago(5)),
            // Top 51-100
            ("gương chiếu hậu xe tải",  60,   140, cat1?.Id, Ago(4)),
            ("lót sàn cao su ô tô",     75,   110, cat1?.Id, Ago(4)),
            ("gạt nước kính xe tải",    90,    85, cat1?.Id, Ago(3)),
        };

        var keywords = keywordDefs.Select((kd, i) => new SeoKeyword
        {
            Keyword        = kd.Item1,
            CurrentRanking = kd.Item2,
            SearchVolume   = kd.Item3,
            CategoryId     = kd.Item4,
            Status         = KeywordStatus.Active,
            Language       = "vi",
            Priority       = i < 3 ? 5 : i < 6 ? 4 : i < 9 ? 3 : 2,
            CreatedBy      = "system",
            CreatedAt      = kd.Item5,
            ModifiedAt     = kd.Item5.AddDays(2),
        }).ToList();

        db.SeoKeywords.AddRange(keywords);
        await db.SaveChangesAsync();

        // Ranking history — 12 tháng cho top 10 keywords
        var reloadedKw = await db.SeoKeywords.Take(10).ToListAsync();
        var rankings   = new List<SeoKeywordRanking>();

        // Lịch sử ranking từng tháng, position cải thiện dần
        var history = new Dictionary<string, int[]>
        {
            ["ô tô độ"]             = [8, 6, 5, 4, 3, 2, 2, 1, 1, 1, 1, 1],
            ["mặt calang xe tải"]   = [15,12, 9, 7, 5, 4, 3, 3, 2, 2, 2, 2],
            ["đèn led ô tô"]        = [20,18,14,11, 8, 6, 5, 4, 3, 3, 3, 3],
            ["calang hilux"]        = [22,20,16,13,10, 8, 7, 6, 5, 5, 5, 5],
            ["vô lăng xpander"]     = [30,26,22,18,14,11, 9, 8, 7, 7, 7, 7],
            ["phụ tùng xe tải"]     = [35,30,27,23,19,15,12,11, 9, 9, 9, 9],
            ["đèn hậu fortuner"]    = [45,40,35,30,25,20,18,16,14,13,12,12],
            ["mâm xe mitsubishi"]   = [50,45,40,36,31,27,23,20,18,16,15,15],
            ["phụ kiện xe bán tải"] = [55,50,45,40,35,30,26,23,21,19,18,18],
            ["kính chiếu hậu xe hơi"]=[65,60,55,49,44,39,35,32,29,27,25,25],
        };

        for (int m = 11; m >= 0; m--)
        {
            var checkedAt = new DateTime(
                DateTime.UtcNow.AddMonths(-m).Year,
                DateTime.UtcNow.AddMonths(-m).Month,
                15, 0, 0, 0, DateTimeKind.Utc);

            int histIdx = 11 - m;

            foreach (var kw in reloadedKw)
            {
                if (!history.TryGetValue(kw.Keyword, out var positions)) continue;
                rankings.Add(new SeoKeywordRanking
                {
                    KeywordId    = kw.Id,
                    Position     = positions[histIdx],
                    SearchEngine = "Google",
                    Volume       = kw.SearchVolume,
                    CheckedAt    = checkedAt,
                    CreatedBy    = "system",
                    CreatedAt    = checkedAt,
                });
            }
        }

        db.SeoKeywordRankings.AddRange(rankings);
        await db.SaveChangesAsync();
    }

    // ── Customers ────────────────────────────────────────────────────────────
    private static async Task SeedCustomersAsync(AppDbContext db)
    {
        if (await db.Customers.AnyAsync()) return;

        var hcmQ1  = await db.Areas.FirstOrDefaultAsync(a => a.Code == "HCM-Q1A");
        var hcmQ7  = await db.Areas.FirstOrDefaultAsync(a => a.Code == "HCM-Q7A");
        var hnHk   = await db.Areas.FirstOrDefaultAsync(a => a.Code == "HN-HK");
        var hnBd   = await db.Areas.FirstOrDefaultAsync(a => a.Code == "HN-BD");
        var dnHc   = await db.Areas.FirstOrDefaultAsync(a => a.Code == "DN-HC");
        var ctNk   = await db.Areas.FirstOrDefaultAsync(a => a.Code == "CT-NK");

        db.Customers.AddRange(
            // T-5 tháng
            new Customer
            {
                Code = "KH001", Name = "Công ty TNHH Ô Tô Miền Nam", ShortName = "Auto Miền Nam",
                Phone = "0281234501", Email = "info@automienna.vn", Website = "automienna.vn",
                Address = "123 Nguyễn Văn Linh, Quận 7, TP.HCM",
                Representative = "Nguyễn Thanh Bình", RepresentativeTitle = "Giám đốc",
                Status = CustomerStatus.Active, Source = "REFERRAL", Industry = "AUTO",
                AreaId = hcmQ7?.Id, FirstContactDate = Ago(5, 20),
                Note = "Khách hàng lớn, chuyên phân phối phụ kiện xe tải",
                CreatedBy = "system", CreatedAt = Ago(5, 15),
            },
            new Customer
            {
                Code = "KH002", Name = "Garage Hùng Phát", ShortName = "Hùng Phát",
                Phone = "0281234502", Email = "hungphat@gmail.com",
                Address = "45 Lý Thường Kiệt, Quận 10, TP.HCM",
                Representative = "Trần Văn Hùng", RepresentativeTitle = "Chủ cơ sở",
                Status = CustomerStatus.Active, Source = "WEBSITE", Industry = "AUTO",
                AreaId = hcmQ1?.Id, FirstContactDate = Ago(5, 10),
                CreatedBy = "system", CreatedAt = Ago(5),
            },
            // T-4 tháng
            new Customer
            {
                Code = "KH003", Name = "Cty CP Thương Mại Xe Tải Bắc Nam", ShortName = "Xe Tải Bắc Nam",
                Phone = "0241234503", Email = "xetaibacnam@company.vn",
                Address = "78 Trần Phú, Ba Đình, Hà Nội",
                Representative = "Lê Văn Đức", RepresentativeTitle = "Giám đốc kinh doanh",
                Status = CustomerStatus.Active, Source = "EVENT", Industry = "LOGISTICS",
                AreaId = hnBd?.Id, FirstContactDate = Ago(4, 15),
                Note = "Gặp tại triển lãm xe tải tháng 1",
                CreatedBy = "system", CreatedAt = Ago(4, 10),
            },
            new Customer
            {
                Code = "KH004", Name = "Đại lý xe Minh Quang", ShortName = "Minh Quang",
                Phone = "0241234504", Email = "minhquang.xe@gmail.com",
                Address = "12 Hoàn Kiếm, Hà Nội",
                Representative = "Phạm Minh Quang", RepresentativeTitle = "Chủ đại lý",
                Status = CustomerStatus.Potential, Source = "COLD_CALL", Industry = "AUTO",
                AreaId = hnHk?.Id, FirstContactDate = Ago(4, 5),
                CreatedBy = "system", CreatedAt = Ago(4),
            },
            // T-3 tháng
            new Customer
            {
                Code = "KH005", Name = "Xưởng sửa chữa ô tô Đà Nẵng", ShortName = "Auto ĐN",
                Phone = "0511234505", Email = "autodnang@gmail.com",
                Address = "23 Hải Châu, Đà Nẵng",
                Representative = "Võ Thị Hoa", RepresentativeTitle = "Quản lý",
                Status = CustomerStatus.Active, Source = "SOCIAL", Industry = "AUTO",
                AreaId = dnHc?.Id, FirstContactDate = Ago(3, 20),
                CreatedBy = "system", CreatedAt = Ago(3, 15),
            },
            new Customer
            {
                Code = "KH006", Name = "Cty TNHH Vận Tải Mekong", ShortName = "Vận Tải Mekong",
                Phone = "0711234506", Email = "vantaimekong@company.vn",
                Address = "56 Ninh Kiều, Cần Thơ",
                Representative = "Nguyễn Hoàng Long", RepresentativeTitle = "Giám đốc",
                Status = CustomerStatus.Potential, Source = "REFERRAL", Industry = "LOGISTICS",
                AreaId = ctNk?.Id, FirstContactDate = Ago(3, 10),
                Note = "Có nhu cầu mua số lượng lớn đèn xe tải",
                CreatedBy = "system", CreatedAt = Ago(3),
            },
            // T-2 tháng
            new Customer
            {
                Code = "KH007", Name = "Showroom Xe Hơi Sài Gòn Star", ShortName = "SG Star",
                Phone = "0281234507", Email = "sgstar@showroom.vn",
                Address = "89 Nguyễn Huệ, Quận 1, TP.HCM",
                Representative = "Trần Thị Thu", RepresentativeTitle = "Giám đốc sales",
                Status = CustomerStatus.Active, Source = "WEBSITE", Industry = "AUTO",
                AreaId = hcmQ1?.Id, FirstContactDate = Ago(2, 20),
                CreatedBy = "system", CreatedAt = Ago(2, 18),
            },
            new Customer
            {
                Code = "KH008", Name = "Cty CP Logistics Phương Nam", ShortName = "Logistics PN",
                Phone = "0281234508", Email = "phuongnam.logistics@gmail.com",
                Address = "34 Tân Bình, TP.HCM",
                Representative = "Lý Văn Nam", RepresentativeTitle = "Trưởng phòng mua hàng",
                Status = CustomerStatus.Lost, Source = "COLD_CALL", Industry = "LOGISTICS",
                AreaId = hcmQ7?.Id, FirstContactDate = Ago(2, 10),
                Note = "Không chốt được giá, cần theo dõi lại Q3",
                CreatedBy = "system", CreatedAt = Ago(2, 5),
            },
            // Tháng này — hiển thị trong leads
            new Customer
            {
                Code = "KH009", Name = "Đại lý Ô Tô Bắc Giang", ShortName = "Auto Bắc Giang",
                Phone = "0241234509", Email = "autobacgiang@gmail.com",
                Address = "67 Lê Lợi, Bắc Giang",
                Representative = "Đỗ Văn Hải", RepresentativeTitle = "Chủ đại lý",
                Status = CustomerStatus.Potential, Source = "REFERRAL", Industry = "AUTO",
                AreaId = hnHk?.Id, FirstContactDate = Ago(0, 8),
                Note = "Do KH002 giới thiệu, quan tâm đèn led và mặt calang",
                CreatedBy = "system", CreatedAt = Ago(0, 7),
            },
            new Customer
            {
                Code = "KH010", Name = "Xưởng độ xe VIP Motors", ShortName = "VIP Motors",
                Phone = "0281234510", Email = "vipmotors.vn@gmail.com",
                Address = "12 Bình Thạnh, TP.HCM",
                Representative = "Hoàng Anh Kiệt", RepresentativeTitle = "Giám đốc",
                Status = CustomerStatus.Potential, Source = "SOCIAL", Industry = "AUTO",
                AreaId = hcmQ1?.Id, FirstContactDate = Ago(0, 4),
                Note = "Liên hệ qua Instagram, quan tâm vô lăng và nội thất xe",
                CreatedBy = "system", CreatedAt = Ago(0, 3),
            });
        await db.SaveChangesAsync();
    }

    // ── Contracts ────────────────────────────────────────────────────────────
    private static async Task SeedContractsAsync(AppDbContext db)
    {
        if (await db.Contracts.AnyAsync()) return;

        var customers = await db.Customers
            .Where(c => c.Status == CustomerStatus.Active)
            .ToListAsync();
        var contractTypes = await db.ContractTypes.ToListAsync();
        if (!customers.Any() || !contractTypes.Any()) return;

        var dichVu  = contractTypes.First(t => t.Name.Contains("dịch vụ"));
        var muaBan  = contractTypes.First(t => t.Name.Contains("mua bán"));
        var daiLy   = contractTypes.First(t => t.Name.Contains("đại lý"));

        db.Contracts.AddRange(
            new Contract
            {
                Code = "HD001", Name = "Hợp đồng cung cấp đèn LED xe tải",
                CustomerId = customers[0].Id, ContractTypeId = dichVu.Id,
                StartDate = Ago(5), EndDate = Ago(5).AddMonths(12),
                Value = 85_000_000, TaxRate = 10, TaxAmount = 8_500_000, TotalValue = 93_500_000,
                Currency = "VND", Status = ContractStatus.Active,
                SignedBy = "Nguyễn Thanh Bình", SignedDate = Ago(5),
                CreatedBy = "system", CreatedAt = Ago(5, 3),
            },
            new Contract
            {
                Code = "HD002", Name = "Hợp đồng phân phối mặt calang",
                CustomerId = customers[1].Id, ContractTypeId = muaBan.Id,
                StartDate = Ago(4), EndDate = Ago(4).AddMonths(6),
                Value = 42_000_000, TaxRate = 10, TaxAmount = 4_200_000, TotalValue = 46_200_000,
                Currency = "VND", Status = ContractStatus.Active,
                SignedBy = "Trần Văn Hùng", SignedDate = Ago(4),
                CreatedBy = "system", CreatedAt = Ago(4, 2),
            },
            new Contract
            {
                Code = "HD003", Name = "Hợp đồng đại lý phụ tùng xe tải khu vực HN",
                CustomerId = customers.Count > 2 ? customers[2].Id : customers[0].Id,
                ContractTypeId = daiLy.Id,
                StartDate = Ago(3), EndDate = Ago(3).AddMonths(12),
                Value = 120_000_000, TaxRate = 10, TaxAmount = 12_000_000, TotalValue = 132_000_000,
                Currency = "VND", Status = ContractStatus.Active,
                SignedBy = "Lê Văn Đức", SignedDate = Ago(3),
                CreatedBy = "system", CreatedAt = Ago(3, 1),
            },
            new Contract
            {
                Code = "HD004", Name = "Hợp đồng cung cấp vô lăng và nội thất",
                CustomerId = customers.Count > 3 ? customers[3].Id : customers[0].Id,
                ContractTypeId = muaBan.Id,
                StartDate = Ago(6), EndDate = Ago(6).AddMonths(6),
                Value = 28_000_000, TaxRate = 10, TaxAmount = 2_800_000, TotalValue = 30_800_000,
                Currency = "VND", Status = ContractStatus.Expired,
                SignedBy = "Võ Thị Hoa", SignedDate = Ago(6),
                CreatedBy = "system", CreatedAt = Ago(6, 3),
            },
            new Contract
            {
                Code = "HD005", Name = "Hợp đồng bảo trì phụ tùng hàng tháng",
                CustomerId = customers[0].Id, ContractTypeId = dichVu.Id,
                StartDate = Ago(2), EndDate = Ago(2).AddMonths(24),
                Value = 18_000_000, TaxRate = 10, TaxAmount = 1_800_000, TotalValue = 19_800_000,
                Currency = "VND", Status = ContractStatus.Active,
                SignedBy = "Nguyễn Thanh Bình", SignedDate = Ago(2),
                Note = "Thanh toán hàng tháng, hạn 5 ngày đầu tháng",
                CreatedBy = "system", CreatedAt = Ago(2, 1),
            });
        await db.SaveChangesAsync();
    }

    // ── SEO Articles ─────────────────────────────────────────────────────────
    private static async Task SeedSeoArticlesAsync(AppDbContext db)
    {
        if (await db.SeoArticles.AnyAsync()) return;

        var keywords = await db.SeoKeywords.Take(8).ToListAsync();
        var cat1 = await db.SeoCategories.FirstOrDefaultAsync(c => c.Slug == "phu-kien-o-to");
        var cat2 = await db.SeoCategories.FirstOrDefaultAsync(c => c.Slug == "den-xe-hoi");
        if (!keywords.Any()) return;

        var kw = (int idx) => keywords[idx % keywords.Count].Id;

        db.SeoArticles.AddRange(
            // T-5 tháng — Published
            new SeoArticle
            {
                Title = "Top 10 mặt calang xe tải bán chạy nhất 2024", Slug = "top-10-mat-calang-xe-tai-ban-chay",
                MetaDescription = "Tổng hợp 10 mẫu mặt calang xe tải được ưa chuộng nhất thị trường Việt Nam năm 2024.",
                Content = "[Nội dung bài viết về top 10 mặt calang xe tải...]",
                WordCount = 1250, ReadTimeMinutes = 6, ViewCount = 3240,
                Status = ArticleStatus.Published, PublishedAt = Ago(5, 10),
                AiGenerated = false, KeywordId = kw(1), CategoryId = cat1?.Id,
                CreatedBy = "nv.an", CreatedAt = Ago(5, 15), ModifiedAt = Ago(5, 10),
            },
            new SeoArticle
            {
                Title = "Đèn LED ô tô loại nào sáng nhất? So sánh chi tiết", Slug = "den-led-o-to-loai-nao-sang-nhat",
                MetaDescription = "So sánh các loại đèn LED ô tô phổ biến về độ sáng, tuổi thọ và giá thành.",
                Content = "[Nội dung bài viết so sánh đèn LED...]",
                WordCount = 1420, ReadTimeMinutes = 7, ViewCount = 2870,
                Status = ArticleStatus.Published, PublishedAt = Ago(5, 5),
                AiGenerated = true, AiModel = "gpt-4o-mini", KeywordId = kw(2), CategoryId = cat2?.Id,
                CreatedBy = "lh.nam", CreatedAt = Ago(5, 8), ModifiedAt = Ago(5, 5),
            },
            // T-4 tháng — Published
            new SeoArticle
            {
                Title = "Hướng dẫn chọn mua calang Hilux đúng loại", Slug = "huong-dan-chon-calang-hilux",
                MetaDescription = "Cách chọn mua calang Hilux chính hãng, tránh hàng giả, giá tốt nhất thị trường.",
                Content = "[Nội dung hướng dẫn chọn calang Hilux...]",
                WordCount = 980, ReadTimeMinutes = 5, ViewCount = 1650,
                Status = ArticleStatus.Published, PublishedAt = Ago(4, 20),
                AiGenerated = false, KeywordId = kw(3), CategoryId = cat1?.Id,
                CreatedBy = "nv.an", CreatedAt = Ago(4, 22), ModifiedAt = Ago(4, 20),
            },
            new SeoArticle
            {
                Title = "Vô lăng Xpander độ đẹp — 5 mẫu hot nhất", Slug = "vo-lang-xpander-do-dep",
                MetaDescription = "Gợi ý 5 mẫu vô lăng độ đẹp nhất cho Mitsubishi Xpander, giá từ 2 triệu.",
                Content = "[Nội dung bài viết về vô lăng Xpander...]",
                WordCount = 860, ReadTimeMinutes = 4, ViewCount = 1230,
                Status = ArticleStatus.Published, PublishedAt = Ago(4, 12),
                AiGenerated = true, AiModel = "gpt-4o-mini", KeywordId = kw(4), CategoryId = cat1?.Id,
                CreatedBy = "lh.nam", CreatedAt = Ago(4, 14), ModifiedAt = Ago(4, 12),
            },
            new SeoArticle
            {
                Title = "Phụ tùng xe tải Hyundai giá rẻ — Mua ở đâu?", Slug = "phu-tung-xe-tai-hyundai-gia-re",
                MetaDescription = "Địa chỉ mua phụ tùng xe tải Hyundai chính hãng, giá tốt tại TP.HCM và Hà Nội.",
                Content = "[Nội dung bài viết về phụ tùng xe tải...]",
                WordCount = 1100, ReadTimeMinutes = 5, ViewCount = 980,
                Status = ArticleStatus.Archived, PublishedAt = Ago(4, 2),
                AiGenerated = false, KeywordId = kw(5), CategoryId = cat1?.Id,
                CreatedBy = "nv.an", CreatedAt = Ago(4, 5), ModifiedAt = Ago(4, 2),
            },
            // T-3 tháng — Published
            new SeoArticle
            {
                Title = "Đèn hậu Fortuner 2023 — Nâng cấp loại nào?", Slug = "den-hau-fortuner-2023-nang-cap",
                MetaDescription = "Review các loại đèn hậu độ cho Toyota Fortuner 2023, giá từ 1.5 triệu.",
                Content = "[Nội dung review đèn hậu Fortuner...]",
                WordCount = 1050, ReadTimeMinutes = 5, ViewCount = 2100,
                Status = ArticleStatus.Published, PublishedAt = Ago(3, 20),
                AiGenerated = true, AiModel = "gpt-4o-mini", KeywordId = kw(6), CategoryId = cat2?.Id,
                CreatedBy = "vm.tuan", CreatedAt = Ago(3, 22), ModifiedAt = Ago(3, 20),
            },
            new SeoArticle
            {
                Title = "Mâm xe Mitsubishi Xpander — Kích thước và giá", Slug = "mam-xe-mitsubishi-xpander",
                MetaDescription = "Tổng hợp các loại mâm xe Mitsubishi Xpander phổ biến, kích thước chuẩn và giá thị trường.",
                Content = "[Nội dung về mâm xe Mitsubishi...]",
                WordCount = 920, ReadTimeMinutes = 4, ViewCount = 1560,
                Status = ArticleStatus.Published, PublishedAt = Ago(3, 10),
                AiGenerated = false, KeywordId = kw(7), CategoryId = cat1?.Id,
                CreatedBy = "lh.nam", CreatedAt = Ago(3, 12), ModifiedAt = Ago(3, 10),
            },
            new SeoArticle
            {
                Title = "Kính chiếu hậu xe hơi điện gập — Top 5 loại tốt", Slug = "kinh-chieu-hau-xe-hoi-dien-gap",
                MetaDescription = "Đánh giá 5 loại gương chiếu hậu điện gập cho xe hơi, chống nước, tích hợp xi nhan.",
                Content = "[Nội dung về kính chiếu hậu điện gập...]",
                WordCount = 1180, ReadTimeMinutes = 6, ViewCount = 890,
                Status = ArticleStatus.Published, PublishedAt = Ago(3, 3),
                AiGenerated = true, AiModel = "gpt-4o-mini", KeywordId = kw(0), CategoryId = cat1?.Id,
                CreatedBy = "vm.tuan", CreatedAt = Ago(3, 5), ModifiedAt = Ago(3, 3),
            },
            // T-2 tháng — mix
            new SeoArticle
            {
                Title = "Ắc quy xe tải 12V — Bao nhiêu AH là đủ?", Slug = "ac-quy-xe-tai-12v-bao-nhieu-ah",
                MetaDescription = "Hướng dẫn chọn ắc quy xe tải 12V theo tải trọng xe và mức độ sử dụng.",
                Content = "[Nội dung về ắc quy xe tải...]",
                WordCount = 840, ReadTimeMinutes = 4, ViewCount = 720,
                Status = ArticleStatus.Published, PublishedAt = Ago(2, 18),
                AiGenerated = false, KeywordId = kw(1), CategoryId = cat1?.Id,
                CreatedBy = "lh.nam", CreatedAt = Ago(2, 20), ModifiedAt = Ago(2, 18),
            },
            new SeoArticle
            {
                Title = "Lót sàn cao su ô tô có tốt hơn thảm vải không?", Slug = "lot-san-cao-su-o-to-co-tot-hon",
                MetaDescription = "So sánh lót sàn cao su và thảm vải ô tô: bền, dễ vệ sinh, cách nhiệt.",
                Content = "[Nội dung so sánh lót sàn...]",
                WordCount = 760, ReadTimeMinutes = 4, ViewCount = 540,
                Status = ArticleStatus.Review, PublishedAt = null,
                ReviewNote = "Cần bổ sung thêm hình ảnh minh họa",
                AiGenerated = true, AiModel = "gpt-4o-mini", KeywordId = kw(2), CategoryId = cat1?.Id,
                CreatedBy = "vm.tuan", CreatedAt = Ago(2, 10), ModifiedAt = Ago(2, 8),
            },
            // T-1 tháng
            new SeoArticle
            {
                Title = "Gạt nước xe tải HINO — Thay bao lâu một lần?", Slug = "gat-nuoc-xe-tai-hino-thay-bao-lau",
                MetaDescription = "Chu kỳ thay gạt nước xe tải HINO và cách chọn lưỡi gạt phù hợp.",
                Content = "[Nội dung về gạt nước xe tải...]",
                WordCount = 680, ReadTimeMinutes = 3, ViewCount = 310,
                Status = ArticleStatus.Published, PublishedAt = Ago(1, 15),
                AiGenerated = false, KeywordId = kw(3), CategoryId = cat1?.Id,
                CreatedBy = "nv.an", CreatedAt = Ago(1, 18), ModifiedAt = Ago(1, 15),
            },
            new SeoArticle
            {
                Title = "Phuộc giảm xóc xe tải — Dấu hiệu cần thay sớm", Slug = "phuoc-giam-xoc-xe-tai-dau-hieu-thay",
                MetaDescription = "5 dấu hiệu phuộc giảm xóc xe tải đã hỏng và cần thay ngay để đảm bảo an toàn.",
                Content = "[Nội dung về phuộc giảm xóc...]",
                WordCount = 920, ReadTimeMinutes = 4, ViewCount = 280,
                Status = ArticleStatus.Review, PublishedAt = null,
                ReviewNote = "Cần kiểm tra lại các thông số kỹ thuật",
                AiGenerated = true, AiModel = "gpt-4o-mini", KeywordId = kw(4), CategoryId = cat1?.Id,
                CreatedBy = "lh.nam", CreatedAt = Ago(1, 8), ModifiedAt = Ago(1, 6),
            },
            new SeoArticle
            {
                Title = "Gương chiếu hậu xe tải bị mờ — Nguyên nhân và cách xử lý", Slug = "guong-chieu-hau-xe-tai-bi-mo",
                MetaDescription = "Tại sao gương xe tải bị mờ và cách xử lý nhanh tại nhà không cần ra tiệm.",
                Content = "[Nội dung về gương chiếu hậu...]",
                WordCount = 750, ReadTimeMinutes = 4, ViewCount = 195,
                Status = ArticleStatus.Published, PublishedAt = Ago(1, 3),
                AiGenerated = false, KeywordId = kw(5), CategoryId = cat1?.Id,
                CreatedBy = "vm.tuan", CreatedAt = Ago(1, 5), ModifiedAt = Ago(1, 3),
            },
            // Tháng này
            new SeoArticle
            {
                Title = "Ô tô độ đèn xenon có bị phạt không? Quy định 2025", Slug = "o-to-do-den-xenon-co-bi-phat-khong",
                MetaDescription = "Quy định pháp luật về độ đèn xe ô tô 2025, những điều cần biết để tránh bị phạt.",
                Content = "[Bản nháp — đang viết...]",
                WordCount = 320, ReadTimeMinutes = 2, ViewCount = 0,
                Status = ArticleStatus.Draft, PublishedAt = null,
                AiGenerated = false, KeywordId = kw(0), CategoryId = cat2?.Id,
                CreatedBy = "lh.nam", CreatedAt = Ago(0, 3), ModifiedAt = Ago(0, 3),
            },
            new SeoArticle
            {
                Title = "Phụ kiện xe bán tải bán chạy tháng 5/2025", Slug = "phu-kien-xe-ban-tai-ban-chay-thang-5",
                MetaDescription = "Danh sách phụ kiện xe bán tải được mua nhiều nhất tháng 5/2025 theo số liệu thực tế.",
                Content = "[Bản nháp — đang hoàn thiện...]",
                WordCount = 450, ReadTimeMinutes = 2, ViewCount = 0,
                Status = ArticleStatus.Draft, PublishedAt = null,
                AiGenerated = true, AiModel = "gpt-4o-mini", KeywordId = kw(6), CategoryId = cat1?.Id,
                CreatedBy = "vm.tuan", CreatedAt = Ago(0, 1), ModifiedAt = Ago(0, 1),
            });
        await db.SaveChangesAsync();
    }

    // ── Customer Activities ──────────────────────────────────────────────────
    private static async Task SeedCustomerActivitiesAsync(AppDbContext db)
    {
        if (await db.CustomerActivities.AnyAsync()) return;

        var customers = await db.Customers.Take(6).ToListAsync();
        var employees = await db.Employees.Take(3).ToListAsync();
        if (!customers.Any() || !employees.Any()) return;

        var em0 = employees[0].Id;
        var em1 = employees.Count > 1 ? employees[1].Id : em0;
        var em2 = employees.Count > 2 ? employees[2].Id : em0;

        var activities = new List<CustomerActivity>();
        foreach (var (cust, i) in customers.Select((c, i) => (c, i)))
        {
            activities.AddRange([
                new CustomerActivity
                {
                    CustomerId = cust.Id, EmployeeId = em0,
                    ActivityType = "CALL", Subject = "Chào hàng lần đầu",
                    Content = "Gọi điện giới thiệu sản phẩm, khách hàng quan tâm và hẹn gặp.",
                    ActivityDate = cust.CreatedAt.AddDays(1),
                    Outcome = "Khách đồng ý gặp mặt",
                    NextFollowUpDate = cust.CreatedAt.AddDays(5),
                    CreatedBy = "system", CreatedAt = cust.CreatedAt.AddDays(1),
                },
                new CustomerActivity
                {
                    CustomerId = cust.Id, EmployeeId = i % 2 == 0 ? em1 : em2,
                    ActivityType = "MEETING", Subject = "Gặp mặt tư vấn sản phẩm",
                    Content = "Demo sản phẩm tại văn phòng khách hàng. Trình bày bảng giá và chính sách chiết khấu.",
                    ActivityDate = cust.CreatedAt.AddDays(6),
                    Outcome = "Khách hàng yêu cầu báo giá chi tiết",
                    NextFollowUpDate = cust.CreatedAt.AddDays(10),
                    CreatedBy = "system", CreatedAt = cust.CreatedAt.AddDays(6),
                },
                new CustomerActivity
                {
                    CustomerId = cust.Id, EmployeeId = em0,
                    ActivityType = "EMAIL", Subject = "Gửi báo giá và hợp đồng mẫu",
                    Content = "Email đính kèm báo giá chi tiết và mẫu hợp đồng để khách hàng xem xét.",
                    ActivityDate = cust.CreatedAt.AddDays(11),
                    Outcome = "Đã gửi, chờ phản hồi",
                    NextFollowUpDate = cust.CreatedAt.AddDays(15),
                    CreatedBy = "system", CreatedAt = cust.CreatedAt.AddDays(11),
                },
            ]);
        }

        db.CustomerActivities.AddRange(activities);
        await db.SaveChangesAsync();
    }

    // ── Notifications ────────────────────────────────────────────────────────
    private static async Task SeedNotificationsAsync(AppDbContext db)
    {
        if (await db.Notifications.AnyAsync()) return;

        var admin = await db.Users.FirstOrDefaultAsync(u => u.Username == "admin");
        if (admin == null) return;

        db.Notifications.AddRange(
            new Notification
            {
                UserId = admin.Id,
                Title = "Có bài viết SEO mới cần duyệt",
                Content = "Một bài viết đang ở trạng thái Review. Mở danh sách bài viết để kiểm tra nội dung.",
                Type = "Info",
                LinkUrl = "/seo/articles",
                CreatedBy = "system",
                CreatedAt = DateTime.UtcNow.AddMinutes(-20),
            },
            new Notification
            {
                UserId = admin.Id,
                Title = "Từ khóa có thứ hạng thay đổi",
                Content = "Một số từ khóa SEO vừa cập nhật thứ hạng mới trong dashboard.",
                Type = "Success",
                LinkUrl = "/seo/keywords",
                CreatedBy = "system",
                CreatedAt = DateTime.UtcNow.AddHours(-2),
            },
            new Notification
            {
                UserId = admin.Id,
                Title = "Nhắc kiểm tra khách hàng mới",
                Content = "Có khách hàng mới được thêm vào hệ thống trong hôm nay.",
                Type = "Warning",
                LinkUrl = "/customers",
                CreatedBy = "system",
                CreatedAt = DateTime.UtcNow.AddHours(-6),
            }
        );

        await db.SaveChangesAsync();
    }
}
