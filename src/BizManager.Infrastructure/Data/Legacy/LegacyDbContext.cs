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
    public DbSet<TSeoBaiViet> TSeoBaiViets => Set<TSeoBaiViet>();
    public DbSet<TSeoCategoryBaiViet> TSeoCategoryBaiViets => Set<TSeoCategoryBaiViet>();
    public DbSet<TSeoKeyword> TSeoKeywords => Set<TSeoKeyword>();
    public DbSet<TLogWeb> TLogWebs => Set<TLogWeb>();
    public DbSet<TBizNotificationRead> TBizNotificationReads => Set<TBizNotificationRead>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // USERS
        modelBuilder.Entity<TUser>(e =>
        {
            e.ToTable("USERS");
            e.HasKey(x => x.ID);
            e.Property(x => x.ID).ValueGeneratedOnAdd(); // USERS.ID is IDENTITY
        });

        // TCustomer — some columns only exist in AppClean, not in 01_XMS
        modelBuilder.Entity<TCustomer>(e =>
        {
            e.ToTable("TCustomer");
            e.HasKey(x => x.CustomerID);
            e.Property(x => x.Nganh_Nghe).IsRequired(false);
            e.Property(x => x.KH_Cong_Ty).IsRequired(false);
            e.Property(x => x.RegionID).IsRequired(false);
            e.Property(x => x.Staff_ID).IsRequired(false);
            e.Property(x => x.Tiem_Nang_ID).IsRequired(false);
            e.Property(x => x.Total_Contract).HasPrecision(18,2).IsRequired(false);
            e.Property(x => x.Total_Payment).HasPrecision(18,2).IsRequired(false);
            e.Property(x => x.CustomerID).ValueGeneratedOnAdd();
        });

        // TContract
        modelBuilder.Entity<TContract>(e =>
        {
            e.ToTable("TContract");
            e.HasKey(x => x.ContractID);
            e.Property(x => x.ContractID).ValueGeneratedOnAdd();
            e.Property(x => x.Total).HasPrecision(18, 2);
            e.Property(x => x.ValueBefTax).HasPrecision(18, 2);
        });

        // TProject
        modelBuilder.Entity<TProject>(e =>
        {
            e.ToTable("TProject");
            e.HasKey(x => x.ProjectID);
            e.Property(x => x.ProjectID).ValueGeneratedOnAdd();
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

        modelBuilder.Entity<TSeoBaiViet>(e => { e.ToTable("TSEO_BaiViet"); e.HasKey(x => x.ID_BaiViet); });
        modelBuilder.Entity<TSeoCategoryBaiViet>(e => { e.ToTable("TSEO_Category_BaiViet"); e.HasKey(x => x.ID); });
        modelBuilder.Entity<TSeoKeyword>(e =>
        {
            e.ToTable("TSEO_Keyword");
            e.HasKey(x => x.ID_Keyword);
            e.Property(x => x.Chi_Phi).HasPrecision(18, 2);
        });

        modelBuilder.Entity<TLogWeb>(e =>
        {
            e.ToTable("TLog_Web");
            e.HasKey(x => x.ID);
        });

        modelBuilder.Entity<TBizNotificationRead>(e =>
        {
            e.ToTable("TBIZ_NotificationRead");
            e.HasKey(x => x.ID);
            e.Property(x => x.ID).ValueGeneratedOnAdd();
            e.HasIndex(x => new { x.UserID, x.NotifKey }).IsUnique();
        });
    }
}
