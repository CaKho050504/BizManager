using BizManager.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BizManager.Infrastructure.Data.Configurations;

// ── BaseCode ─────────────────────────────────────────────────────────────────
public class BaseCodeGroupConfiguration : IEntityTypeConfiguration<BaseCodeGroup>
{
    public void Configure(EntityTypeBuilder<BaseCodeGroup> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.Code).HasMaxLength(50).IsRequired();
        b.Property(x => x.Name).HasMaxLength(200).IsRequired();
        b.Property(x => x.Description).HasMaxLength(500);
        b.HasIndex(x => x.Code).IsUnique();
        b.HasQueryFilter(x => !x.IsDeleted);
    }
}

public class BaseCodeConfiguration : IEntityTypeConfiguration<BaseCode>
{
    public void Configure(EntityTypeBuilder<BaseCode> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.Code).HasMaxLength(50).IsRequired();
        b.Property(x => x.Name).HasMaxLength(200).IsRequired();
        b.Property(x => x.Description).HasMaxLength(500);
        b.Property(x => x.Extra1).HasMaxLength(500);
        b.Property(x => x.Extra2).HasMaxLength(500);
        b.HasIndex(x => new { x.GroupId, x.Code }).IsUnique();
        b.HasQueryFilter(x => !x.IsDeleted);

        b.HasOne(x => x.Group)
         .WithMany(g => g.BaseCodes)
         .HasForeignKey(x => x.GroupId)
         .OnDelete(DeleteBehavior.Cascade);
    }
}

// ── Employee ─────────────────────────────────────────────────────────────────
public class EmployeeConfiguration : IEntityTypeConfiguration<Employee>
{
    public void Configure(EntityTypeBuilder<Employee> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.Code).HasMaxLength(50).IsRequired();
        b.Property(x => x.FullName).HasMaxLength(200).IsRequired();
        b.Property(x => x.Phone).HasMaxLength(20);
        b.Property(x => x.Email).HasMaxLength(200);
        b.Property(x => x.Address).HasMaxLength(500);
        b.Property(x => x.Gender).HasMaxLength(10);
        b.Property(x => x.Position).HasMaxLength(200);
        b.Property(x => x.Department).HasMaxLength(200);
        b.Property(x => x.AvatarUrl).HasMaxLength(500);
        b.Property(x => x.Note).HasMaxLength(1000);
        b.HasIndex(x => x.Code).IsUnique();
        b.HasIndex(x => x.UserId).IsUnique();
        b.HasQueryFilter(x => !x.IsDeleted);

        b.HasOne(x => x.User)
         .WithOne(u => u.Employee)
         .HasForeignKey<Employee>(x => x.UserId)
         .OnDelete(DeleteBehavior.SetNull);

        b.HasOne(x => x.Area)
         .WithMany()
         .HasForeignKey(x => x.AreaId)
         .OnDelete(DeleteBehavior.SetNull);
    }
}

// ── CustomerContact & CustomerActivity ───────────────────────────────────────
public class CustomerContactConfiguration : IEntityTypeConfiguration<CustomerContact>
{
    public void Configure(EntityTypeBuilder<CustomerContact> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.FullName).HasMaxLength(200).IsRequired();
        b.Property(x => x.Title).HasMaxLength(200);
        b.Property(x => x.Department).HasMaxLength(200);
        b.Property(x => x.Phone).HasMaxLength(20);
        b.Property(x => x.Email).HasMaxLength(200);
        b.Property(x => x.Note).HasMaxLength(1000);
        b.HasIndex(x => x.CustomerId);
        b.HasQueryFilter(x => !x.IsDeleted);

        b.HasOne(x => x.Customer)
         .WithMany(c => c.Contacts)
         .HasForeignKey(x => x.CustomerId)
         .OnDelete(DeleteBehavior.Cascade);
    }
}

public class CustomerActivityConfiguration : IEntityTypeConfiguration<CustomerActivity>
{
    public void Configure(EntityTypeBuilder<CustomerActivity> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.ActivityType).HasMaxLength(100).IsRequired();
        b.Property(x => x.Subject).HasMaxLength(500).IsRequired();
        b.Property(x => x.Content).HasMaxLength(4000);
        b.Property(x => x.Outcome).HasMaxLength(1000);
        b.HasIndex(x => x.CustomerId);
        b.HasIndex(x => x.ActivityDate);
        b.HasQueryFilter(x => !x.IsDeleted);

        b.HasOne(x => x.Customer)
         .WithMany(c => c.Activities)
         .HasForeignKey(x => x.CustomerId)
         .OnDelete(DeleteBehavior.Cascade);

        b.HasOne(x => x.Employee)
         .WithMany(e => e.Activities)
         .HasForeignKey(x => x.EmployeeId)
         .OnDelete(DeleteBehavior.SetNull);
    }
}

// ── SEO Keyword Ranking ───────────────────────────────────────────────────────
public class SeoKeywordRankingConfiguration : IEntityTypeConfiguration<SeoKeywordRanking>
{
    public void Configure(EntityTypeBuilder<SeoKeywordRanking> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.SearchEngine).HasMaxLength(50);
        b.Property(x => x.Url).HasMaxLength(1000);
        b.HasIndex(x => x.KeywordId);
        b.HasIndex(x => x.CheckedAt);

        b.HasOne(x => x.Keyword)
         .WithMany(k => k.Rankings)
         .HasForeignKey(x => x.KeywordId)
         .OnDelete(DeleteBehavior.Cascade);
    }
}

// ── System ───────────────────────────────────────────────────────────────────
public class NotificationConfiguration : IEntityTypeConfiguration<Notification>
{
    public void Configure(EntityTypeBuilder<Notification> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.Title).HasMaxLength(500).IsRequired();
        b.Property(x => x.Content).HasMaxLength(2000).IsRequired();
        b.Property(x => x.Type).HasMaxLength(50);
        b.Property(x => x.LinkUrl).HasMaxLength(500);
        b.Property(x => x.RelatedEntityType).HasMaxLength(100);
        b.HasIndex(x => x.UserId);
        b.HasIndex(x => x.IsRead);

        b.HasOne(x => x.User)
         .WithMany(u => u.Notifications)
         .HasForeignKey(x => x.UserId)
         .OnDelete(DeleteBehavior.Cascade);
    }
}

public class AuditLogConfiguration : IEntityTypeConfiguration<AuditLog>
{
    public void Configure(EntityTypeBuilder<AuditLog> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.EntityType).HasMaxLength(200).IsRequired();
        b.Property(x => x.Action).HasMaxLength(100).IsRequired();
        b.Property(x => x.OldValues).HasColumnType("nvarchar(max)");
        b.Property(x => x.NewValues).HasColumnType("nvarchar(max)");
        b.Property(x => x.ChangedFields).HasMaxLength(2000);
        b.Property(x => x.UserId).HasMaxLength(100).IsRequired();
        b.Property(x => x.UserName).HasMaxLength(200).IsRequired();
        b.Property(x => x.IpAddress).HasMaxLength(50);
        b.HasIndex(x => x.EntityType);
        b.HasIndex(x => x.EntityId);
        b.HasIndex(x => x.Timestamp);
        b.HasIndex(x => x.UserId);
    }
}

public class SystemSettingConfiguration : IEntityTypeConfiguration<SystemSetting>
{
    public void Configure(EntityTypeBuilder<SystemSetting> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.Key).HasMaxLength(200).IsRequired();
        b.Property(x => x.Value).HasMaxLength(4000).IsRequired();
        b.Property(x => x.Description).HasMaxLength(500);
        b.Property(x => x.Group).HasMaxLength(100);
        b.HasIndex(x => x.Key).IsUnique();
        b.HasQueryFilter(x => !x.IsDeleted);
    }
}

public class FileAttachmentConfiguration : IEntityTypeConfiguration<FileAttachment>
{
    public void Configure(EntityTypeBuilder<FileAttachment> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.FileName).HasMaxLength(500).IsRequired();
        b.Property(x => x.OriginalName).HasMaxLength(500).IsRequired();
        b.Property(x => x.ContentType).HasMaxLength(200).IsRequired();
        b.Property(x => x.StoragePath).HasMaxLength(1000).IsRequired();
        b.Property(x => x.EntityType).HasMaxLength(100).IsRequired();
        b.Property(x => x.Description).HasMaxLength(500);
        b.HasIndex(x => new { x.EntityType, x.EntityId });
        b.HasQueryFilter(x => !x.IsDeleted);

        b.HasOne(x => x.Customer)
         .WithMany(c => c.Attachments)
         .HasForeignKey(x => x.CustomerId)
         .OnDelete(DeleteBehavior.NoAction);

        b.HasOne(x => x.Contract)
         .WithMany(c => c.Attachments)
         .HasForeignKey(x => x.ContractId)
         .OnDelete(DeleteBehavior.NoAction);
    }
}
