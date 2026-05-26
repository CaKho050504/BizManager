using BizManager.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace BizManager.Infrastructure.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    // Auth
    public DbSet<User> Users => Set<User>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<Permission> Permissions => Set<Permission>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    // CRM
    public DbSet<Customer> Customers => Set<Customer>();
    public DbSet<Contract> Contracts => Set<Contract>();
    public DbSet<ContractType> ContractTypes => Set<ContractType>();

    // Territory
    public DbSet<Region> Regions => Set<Region>();
    public DbSet<Territory> Territories => Set<Territory>();
    public DbSet<SubTerritory> SubTerritories => Set<SubTerritory>();
    public DbSet<Area> Areas => Set<Area>();

    // SEO
    public DbSet<SeoKeyword> SeoKeywords => Set<SeoKeyword>();
    public DbSet<SeoArticle> SeoArticles => Set<SeoArticle>();
    public DbSet<SeoCategory> SeoCategories => Set<SeoCategory>();
    public DbSet<SeoLog> SeoLogs => Set<SeoLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);

        // Global soft-delete filter
        foreach (var entity in modelBuilder.Model.GetEntityTypes())
        {
            var isDeletedProp = entity.FindProperty("IsDeleted");
            if (isDeletedProp != null && isDeletedProp.ClrType == typeof(bool))
            {
                var param = System.Linq.Expressions.Expression.Parameter(entity.ClrType);
                var prop = System.Linq.Expressions.Expression.Property(param, "IsDeleted");
                var filter = System.Linq.Expressions.Expression.Lambda(
                    System.Linq.Expressions.Expression.Not(prop), param);
                entity.SetQueryFilter(filter);
            }
        }
    }

    public override Task<int> SaveChangesAsync(CancellationToken ct = default)
    {
        foreach (var entry in ChangeTracker.Entries())
        {
            if (entry.State == EntityState.Deleted && entry.Entity.GetType().GetProperty("IsDeleted") != null)
            {
                entry.State = EntityState.Modified;
                entry.CurrentValues["IsDeleted"] = true;
                entry.CurrentValues["ModifiedAt"] = DateTime.UtcNow;
            }
        }
        return base.SaveChangesAsync(ct);
    }
}
