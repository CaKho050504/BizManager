using BizManager.Domain.Common;
using BizManager.Domain.Enums;

namespace BizManager.Domain.Entities;

public class Customer : BaseEntity
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public string? Address { get; set; }
    public string? TaxCode { get; set; }
    public CustomerStatus Status { get; set; } = CustomerStatus.Potential;
    public string? Note { get; set; }

    public Guid? AreaId { get; set; }
    public Area? Area { get; set; }
    public ICollection<Contract> Contracts { get; set; } = [];
}

public class Contract : BaseEntity
{
    public string Code { get; set; } = string.Empty;
    public Guid CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    public Guid ContractTypeId { get; set; }
    public ContractType ContractType { get; set; } = null!;
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public decimal Value { get; set; }
    public ContractStatus Status { get; set; } = ContractStatus.Draft;
    public string? Note { get; set; }
}

public class ContractType : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public ICollection<Contract> Contracts { get; set; } = [];
}
