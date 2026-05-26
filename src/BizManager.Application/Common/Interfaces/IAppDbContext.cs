using BizManager.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace BizManager.Application.Common.Interfaces;

public interface IAppDbContext
{
    DbSet<User> Users { get; }
    DbSet<Role> Roles { get; }
    DbSet<Permission> Permissions { get; }
    DbSet<RefreshToken> RefreshTokens { get; }
    DbSet<Customer> Customers { get; }
    DbSet<Contract> Contracts { get; }
    DbSet<ContractType> ContractTypes { get; }
    DbSet<Region> Regions { get; }
    DbSet<Territory> Territories { get; }
    DbSet<SubTerritory> SubTerritories { get; }
    DbSet<Area> Areas { get; }
    DbSet<SeoKeyword> SeoKeywords { get; }
    DbSet<SeoArticle> SeoArticles { get; }
    DbSet<SeoCategory> SeoCategories { get; }
    DbSet<SeoLog> SeoLogs { get; }
    Task<int> SaveChangesAsync(CancellationToken ct = default);
}
