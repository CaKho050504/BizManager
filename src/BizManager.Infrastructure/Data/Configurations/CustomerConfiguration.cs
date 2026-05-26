using BizManager.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BizManager.Infrastructure.Data.Configurations;

public class CustomerConfiguration : IEntityTypeConfiguration<Customer>
{
    public void Configure(EntityTypeBuilder<Customer> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.Code).HasMaxLength(50).IsRequired();
        b.Property(x => x.Name).HasMaxLength(300).IsRequired();
        b.Property(x => x.ShortName).HasMaxLength(100);
        b.Property(x => x.Phone).HasMaxLength(20);
        b.Property(x => x.Phone2).HasMaxLength(20);
        b.Property(x => x.Email).HasMaxLength(200);
        b.Property(x => x.Website).HasMaxLength(300);
        b.Property(x => x.Address).HasMaxLength(500);
        b.Property(x => x.TaxCode).HasMaxLength(20);
        b.Property(x => x.Representative).HasMaxLength(200);
        b.Property(x => x.RepresentativeTitle).HasMaxLength(200);
        b.Property(x => x.Source).HasMaxLength(100);
        b.Property(x => x.Industry).HasMaxLength(200);
        b.Property(x => x.AnnualRevenue).HasColumnType("decimal(18,2)");
        b.Property(x => x.Note).HasMaxLength(1000);
        b.Property(x => x.CreatedBy).HasMaxLength(100);
        b.Property(x => x.ModifiedBy).HasMaxLength(100);
        b.HasIndex(x => x.Code).IsUnique();
        b.HasIndex(x => x.Name);
        b.HasIndex(x => x.Phone);
        b.HasQueryFilter(x => !x.IsDeleted);

        b.HasOne(x => x.Area)
         .WithMany(a => a.Customers)
         .HasForeignKey(x => x.AreaId)
         .OnDelete(DeleteBehavior.SetNull);

        b.HasOne(x => x.AssignedEmployee)
         .WithMany()
         .HasForeignKey(x => x.AssignedEmployeeId)
         .OnDelete(DeleteBehavior.SetNull);

        b.HasOne(x => x.CustomerType)
         .WithMany()
         .HasForeignKey(x => x.CustomerTypeId)
         .OnDelete(DeleteBehavior.SetNull);
    }
}

public class ContractConfiguration : IEntityTypeConfiguration<Contract>
{
    public void Configure(EntityTypeBuilder<Contract> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.Code).HasMaxLength(50).IsRequired();
        b.Property(x => x.Name).HasMaxLength(300);
        b.Property(x => x.Note).HasMaxLength(1000);
        b.Property(x => x.Value).HasColumnType("decimal(18,2)");
        b.Property(x => x.TaxRate).HasColumnType("decimal(5,2)");
        b.Property(x => x.TaxAmount).HasColumnType("decimal(18,2)");
        b.Property(x => x.TotalValue).HasColumnType("decimal(18,2)");
        b.Property(x => x.Currency).HasMaxLength(10);
        b.Property(x => x.SignedBy).HasMaxLength(200);
        b.Property(x => x.CreatedBy).HasMaxLength(100);
        b.Property(x => x.ModifiedBy).HasMaxLength(100);
        b.HasIndex(x => x.Code).IsUnique();
        b.HasIndex(x => x.CustomerId);
        b.HasQueryFilter(x => !x.IsDeleted);

        b.HasOne(x => x.Customer)
         .WithMany(c => c.Contracts)
         .HasForeignKey(x => x.CustomerId)
         .OnDelete(DeleteBehavior.Restrict);

        b.HasOne(x => x.ContractType)
         .WithMany(ct => ct.Contracts)
         .HasForeignKey(x => x.ContractTypeId)
         .OnDelete(DeleteBehavior.Restrict);
    }
}

public class ContractTypeConfiguration : IEntityTypeConfiguration<ContractType>
{
    public void Configure(EntityTypeBuilder<ContractType> b)
    {
        b.HasKey(x => x.Id);
        b.Property(x => x.Name).HasMaxLength(200).IsRequired();
        b.Property(x => x.Description).HasMaxLength(500);
        b.HasIndex(x => x.Name).IsUnique();
        b.HasQueryFilter(x => !x.IsDeleted);
    }
}
