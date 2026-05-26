using System.Security.Cryptography;
using System.Text;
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
        await SeedContractTypesAsync(db);
        await SeedTerritoriesAsync(db);
        await SeedSeoCategoriesAsync(db);
    }

    // ── Roles & Permissions ─────────────────────────────────────────────────
    private static async Task SeedRolesAsync(AppDbContext db)
    {
        if (await db.Roles.AnyAsync()) return;

        var actions = new[]
        {
            // Customer
            "customer.view", "customer.create", "customer.edit", "customer.delete",
            // Contract
            "contract.view", "contract.create", "contract.edit", "contract.delete",
            // SEO
            "seo.keyword.view", "seo.keyword.create", "seo.keyword.edit", "seo.keyword.delete",
            "seo.article.view", "seo.article.create", "seo.article.edit", "seo.article.delete",
            "seo.article.generate",
            // Territory
            "territory.view", "territory.manage",
            // Report
            "report.view", "report.export",
            // Admin only
            "user.manage", "role.manage",
        };

        var adminRole = new Role
        {
            Id = Guid.Parse("00000000-0000-0000-0000-000000000001"),
            Name = "Admin",
            Description = "Toàn quyền hệ thống",
            CreatedBy = "system",
            Permissions = actions.Select(a => new Permission
            {
                ActionCode = a,
                IsAllowed = true,
                CreatedBy = "system"
            }).ToList()
        };

        var managerRole = new Role
        {
            Id = Guid.Parse("00000000-0000-0000-0000-000000000002"),
            Name = "Manager",
            Description = "Quản lý — toàn quyền trừ user/role management",
            CreatedBy = "system",
            Permissions = actions
                .Where(a => a != "user.manage" && a != "role.manage")
                .Select(a => new Permission { ActionCode = a, IsAllowed = true, CreatedBy = "system" })
                .ToList()
        };

        var staffRole = new Role
        {
            Id = Guid.Parse("00000000-0000-0000-0000-000000000003"),
            Name = "Staff",
            Description = "Nhân viên — xem và nhập liệu cơ bản",
            CreatedBy = "system",
            Permissions = new[]
            {
                "customer.view", "customer.create", "customer.edit",
                "contract.view", "contract.create",
                "seo.keyword.view", "seo.article.view",
                "report.view"
            }.Select(a => new Permission { ActionCode = a, IsAllowed = true, CreatedBy = "system" })
             .ToList()
        };

        db.Roles.AddRange(adminRole, managerRole, staffRole);
        await db.SaveChangesAsync();
    }

    // ── Users ───────────────────────────────────────────────────────────────
    private static async Task SeedUsersAsync(AppDbContext db)
    {
        if (await db.Users.AnyAsync()) return;

        var adminRole = await db.Roles.FirstAsync(r => r.Name == "Admin");

        db.Users.Add(new User
        {
            Id = Guid.Parse("00000000-0000-0000-0001-000000000001"),
            Username = "admin",
            PasswordHash = HashPassword("Admin@123"),
            Email = "admin@bizmanager.vn",
            FullName = "Quản trị viên",
            Status = UserStatus.Active,
            RoleId = adminRole.Id,
            CreatedBy = "system"
        });

        await db.SaveChangesAsync();
    }

    // ── Contract Types ──────────────────────────────────────────────────────
    private static async Task SeedContractTypesAsync(AppDbContext db)
    {
        if (await db.ContractTypes.AnyAsync()) return;

        db.ContractTypes.AddRange(
            new ContractType { Name = "Hợp đồng dịch vụ", Description = "Cung cấp dịch vụ", CreatedBy = "system" },
            new ContractType { Name = "Hợp đồng mua bán", Description = "Mua bán hàng hóa", CreatedBy = "system" },
            new ContractType { Name = "Hợp đồng đại lý", Description = "Phân phối đại lý", CreatedBy = "system" },
            new ContractType { Name = "Hợp đồng tư vấn", Description = "Tư vấn chuyên môn", CreatedBy = "system" }
        );
        await db.SaveChangesAsync();
    }

    // ── Territories ─────────────────────────────────────────────────────────
    private static async Task SeedTerritoriesAsync(AppDbContext db)
    {
        if (await db.Regions.AnyAsync()) return;

        var mien_bac = new Region { Code = "MB", Name = "Miền Bắc", CreatedBy = "system" };
        var mien_trung = new Region { Code = "MT", Name = "Miền Trung", CreatedBy = "system" };
        var mien_nam = new Region { Code = "MN", Name = "Miền Nam", CreatedBy = "system" };

        mien_bac.Territories.Add(new Territory
        {
            Code = "HN", Name = "Hà Nội", CreatedBy = "system",
            SubTerritories =
            [
                new SubTerritory
                {
                    Code = "HN-NT", Name = "Hà Nội - Nội thành", CreatedBy = "system",
                    Areas = [
                        new Area { Code = "HN-HK", Name = "Hoàn Kiếm", CreatedBy = "system" },
                        new Area { Code = "HN-BD", Name = "Ba Đình", CreatedBy = "system" },
                        new Area { Code = "HN-DDA", Name = "Đống Đa", CreatedBy = "system" },
                    ]
                },
                new SubTerritory
                {
                    Code = "HN-NG", Name = "Hà Nội - Ngoại thành", CreatedBy = "system",
                    Areas = [
                        new Area { Code = "HN-GV", Name = "Gia Lâm", CreatedBy = "system" },
                        new Area { Code = "HN-TL", Name = "Thanh Liệt", CreatedBy = "system" },
                    ]
                }
            ]
        });

        mien_bac.Territories.Add(new Territory
        {
            Code = "HP", Name = "Hải Phòng", CreatedBy = "system",
            SubTerritories = [
                new SubTerritory
                {
                    Code = "HP-NT", Name = "Hải Phòng - Nội thành", CreatedBy = "system",
                    Areas = [
                        new Area { Code = "HP-NG", Name = "Ngô Quyền", CreatedBy = "system" },
                        new Area { Code = "HP-LB", Name = "Lê Chân", CreatedBy = "system" },
                    ]
                }
            ]
        });

        mien_trung.Territories.Add(new Territory
        {
            Code = "DN", Name = "Đà Nẵng", CreatedBy = "system",
            SubTerritories = [
                new SubTerritory
                {
                    Code = "DN-NT", Name = "Đà Nẵng - Nội thành", CreatedBy = "system",
                    Areas = [
                        new Area { Code = "DN-HK", Name = "Hải Châu", CreatedBy = "system" },
                        new Area { Code = "DN-TK", Name = "Thanh Khê", CreatedBy = "system" },
                    ]
                }
            ]
        });

        mien_nam.Territories.Add(new Territory
        {
            Code = "HCM", Name = "TP. Hồ Chí Minh", CreatedBy = "system",
            SubTerritories = [
                new SubTerritory
                {
                    Code = "HCM-Q1", Name = "HCM - Khu vực Q1-Q3", CreatedBy = "system",
                    Areas = [
                        new Area { Code = "HCM-Q1A", Name = "Quận 1", CreatedBy = "system" },
                        new Area { Code = "HCM-Q3A", Name = "Quận 3", CreatedBy = "system" },
                        new Area { Code = "HCM-BT", Name = "Bình Thạnh", CreatedBy = "system" },
                    ]
                },
                new SubTerritory
                {
                    Code = "HCM-TN", Name = "HCM - Khu vực Tây Nam", CreatedBy = "system",
                    Areas = [
                        new Area { Code = "HCM-Q7A", Name = "Quận 7", CreatedBy = "system" },
                        new Area { Code = "HCM-Q8A", Name = "Quận 8", CreatedBy = "system" },
                    ]
                }
            ]
        });

        mien_nam.Territories.Add(new Territory
        {
            Code = "CT", Name = "Cần Thơ", CreatedBy = "system",
            SubTerritories = [
                new SubTerritory
                {
                    Code = "CT-NT", Name = "Cần Thơ - Nội ô", CreatedBy = "system",
                    Areas = [
                        new Area { Code = "CT-NK", Name = "Ninh Kiều", CreatedBy = "system" },
                        new Area { Code = "CT-BR", Name = "Bình Thủy", CreatedBy = "system" },
                    ]
                }
            ]
        });

        db.Regions.AddRange(mien_bac, mien_trung, mien_nam);
        await db.SaveChangesAsync();
    }

    // ── SEO Categories ──────────────────────────────────────────────────────
    private static async Task SeedSeoCategoriesAsync(AppDbContext db)
    {
        if (await db.SeoCategories.AnyAsync()) return;

        db.SeoCategories.AddRange(
            new SeoCategory { Name = "Dịch vụ", Slug = "dich-vu", CreatedBy = "system" },
            new SeoCategory { Name = "Sản phẩm", Slug = "san-pham", CreatedBy = "system" },
            new SeoCategory { Name = "Tin tức", Slug = "tin-tuc", CreatedBy = "system" },
            new SeoCategory { Name = "Hướng dẫn", Slug = "huong-dan", CreatedBy = "system" },
            new SeoCategory { Name = "Kiến thức ngành", Slug = "kien-thuc-nganh", CreatedBy = "system" }
        );
        await db.SaveChangesAsync();
    }

    // ── Helper ──────────────────────────────────────────────────────────────
    private static string HashPassword(string password)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(password));
        return Convert.ToHexString(bytes).ToLower();
    }
}
