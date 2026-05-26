using BizManager.Domain.Common;
using BizManager.Domain.Enums;

namespace BizManager.Domain.Entities;

public class Customer : BaseEntity
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? ShortName { get; set; }
    public string? Phone { get; set; }
    public string? Phone2 { get; set; }
    public string? Email { get; set; }
    public string? Website { get; set; }
    public string? Address { get; set; }
    public string? TaxCode { get; set; }
    public string? Representative { get; set; }
    public string? RepresentativeTitle { get; set; }
    public CustomerStatus Status { get; set; } = CustomerStatus.Potential;
    public string? Source { get; set; }
    public string? Industry { get; set; }
    public decimal? AnnualRevenue { get; set; }
    public int? EmployeeCount { get; set; }
    public DateTime? FirstContactDate { get; set; }
    public string? Note { get; set; }

    public Guid? AreaId { get; set; }
    public Area? Area { get; set; }
    public Guid? AssignedEmployeeId { get; set; }
    public Employee? AssignedEmployee { get; set; }
    public Guid? CustomerTypeId { get; set; }
    public BaseCode? CustomerType { get; set; }

    public ICollection<Contract> Contracts { get; set; } = [];
    public ICollection<CustomerContact> Contacts { get; set; } = [];
    public ICollection<CustomerActivity> Activities { get; set; } = [];
    public ICollection<FileAttachment> Attachments { get; set; } = [];
}

public class CustomerContact : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    public string FullName { get; set; } = string.Empty;
    public string? Title { get; set; }
    public string? Department { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public bool IsPrimary { get; set; } = false;
    public string? Note { get; set; }
}

public class CustomerActivity : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    public Guid? EmployeeId { get; set; }
    public Employee? Employee { get; set; }
    public string ActivityType { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string? Content { get; set; }
    public DateTime ActivityDate { get; set; }
    public string? Outcome { get; set; }
    public DateTime? NextFollowUpDate { get; set; }
}

public class Contract : BaseEntity
{
    public string Code { get; set; } = string.Empty;
    public string? Name { get; set; }
    public Guid CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    public Guid ContractTypeId { get; set; }
    public ContractType ContractType { get; set; } = null!;
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public decimal Value { get; set; }
    public decimal? TaxRate { get; set; }
    public decimal? TaxAmount { get; set; }
    public decimal? TotalValue { get; set; }
    public string? Currency { get; set; } = "VND";
    public ContractStatus Status { get; set; } = ContractStatus.Draft;
    public string? SignedBy { get; set; }
    public DateTime? SignedDate { get; set; }
    public string? SignatureUrl { get; set; }
    public string? Note { get; set; }
    public ICollection<FileAttachment> Attachments { get; set; } = [];
}

public class ContractType : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public ICollection<Contract> Contracts { get; set; } = [];
}
