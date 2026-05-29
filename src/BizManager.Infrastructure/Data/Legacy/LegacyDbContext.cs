using Microsoft.EntityFrameworkCore;

namespace BizManager.Infrastructure.Data.Legacy;

/// <summary>
/// Read-only DbContext that maps to AppClean's existing (pre-existing) tables.
/// No migrations are run against this context — the tables already exist.
/// </summary>
public class LegacyDbContext(DbContextOptions<LegacyDbContext> options) : DbContext(options)
{
    public DbSet<TUser> TUsers => Set<TUser>();
    public DbSet<TCustomer> TCustomers => Set<TCustomer>();
    public DbSet<TContract> TContracts => Set<TContract>();
    public DbSet<TProject> TProjects => Set<TProject>();
    public DbSet<TDataForSeoKeyword> TDataForSeoKeywords => Set<TDataForSeoKeyword>();
    public DbSet<TEmployee> TEmployees => Set<TEmployee>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // USERS
        modelBuilder.Entity<TUser>(e =>
        {
            e.ToTable("USERS");
            e.HasKey(x => x.ID);
        });

        // TCustomer
        modelBuilder.Entity<TCustomer>(e =>
        {
            e.ToTable("TCustomer");
            e.HasKey(x => x.CustomerID);
        });

        // TContract
        modelBuilder.Entity<TContract>(e =>
        {
            e.ToTable("TContract");
            e.HasKey(x => x.ContractID);
        });

        // TProject
        modelBuilder.Entity<TProject>(e =>
        {
            e.ToTable("TProject");
            e.HasKey(x => x.ProjectID);
        });

        // TDataForSEO_Keyword
        modelBuilder.Entity<TDataForSeoKeyword>(e =>
        {
            e.ToTable("TDataForSEO_Keyword");
            e.HasKey(x => x.ID);
        });

        // TEmployee
        modelBuilder.Entity<TEmployee>(e =>
        {
            e.ToTable("TEmployee");
            e.HasKey(x => x.EmpID);
        });
    }
}
