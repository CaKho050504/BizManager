using BizManager.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BizManager.Infrastructure.Data.Configurations;

public class SeoKeywordConfiguration : IEntityTypeConfiguration<SeoKeyword>
{
    public void Configure(EntityTypeBuilder<SeoKeyword> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.Keyword).HasMaxLength(500).IsRequired();
        b.Property(x => x.Note).HasMaxLength(1000);
        b.Property(x => x.CreatedBy).HasMaxLength(100);
        b.Property(x => x.ModifiedBy).HasMaxLength(100);
        b.HasIndex(x => x.Keyword);
        b.HasIndex(x => x.Status);
        b.HasQueryFilter(x => !x.IsDeleted);

        b.HasOne(x => x.Category)
         .WithMany(c => c.Keywords)
         .HasForeignKey(x => x.CategoryId)
         .OnDelete(DeleteBehavior.SetNull);
    }
}

public class SeoArticleConfiguration : IEntityTypeConfiguration<SeoArticle>
{
    public void Configure(EntityTypeBuilder<SeoArticle> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.Title).HasMaxLength(500).IsRequired();
        b.Property(x => x.Content).HasColumnType("nvarchar(max)").IsRequired();
        b.Property(x => x.MetaDescription).HasMaxLength(300);
        b.Property(x => x.Slug).HasMaxLength(500);
        b.Property(x => x.AiModel).HasMaxLength(100);
        b.Property(x => x.CreatedBy).HasMaxLength(100);
        b.Property(x => x.ModifiedBy).HasMaxLength(100);
        b.HasIndex(x => x.Slug);
        b.HasIndex(x => x.Status);
        b.HasIndex(x => x.KeywordId);
        b.HasQueryFilter(x => !x.IsDeleted);

        b.HasOne(x => x.Keyword)
         .WithMany(k => k.Articles)
         .HasForeignKey(x => x.KeywordId)
         .OnDelete(DeleteBehavior.Restrict);
    }
}

public class SeoCategoryConfiguration : IEntityTypeConfiguration<SeoCategory>
{
    public void Configure(EntityTypeBuilder<SeoCategory> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.Name).HasMaxLength(200).IsRequired();
        b.Property(x => x.Slug).HasMaxLength(200).IsRequired();
        b.HasIndex(x => x.Slug).IsUnique();
        b.HasQueryFilter(x => !x.IsDeleted);

        b.HasOne(x => x.Parent)
         .WithMany(c => c.Children)
         .HasForeignKey(x => x.ParentId)
         .OnDelete(DeleteBehavior.Restrict);
    }
}

public class SeoLogConfiguration : IEntityTypeConfiguration<SeoLog>
{
    public void Configure(EntityTypeBuilder<SeoLog> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.Action).HasMaxLength(200).IsRequired();
        b.Property(x => x.Detail).HasMaxLength(2000);
        b.HasIndex(x => x.KeywordId);
        b.HasIndex(x => x.CreatedAt);

        b.HasOne(x => x.Keyword)
         .WithMany(k => k.Logs)
         .HasForeignKey(x => x.KeywordId)
         .OnDelete(DeleteBehavior.Cascade);
    }
}
