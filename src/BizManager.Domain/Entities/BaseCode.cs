using BizManager.Domain.Common;

namespace BizManager.Domain.Entities;

public class BaseCodeGroup : BaseEntity
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int SortOrder { get; set; } = 0;
    public bool IsSystem { get; set; } = false;
    public ICollection<BaseCode> BaseCodes { get; set; } = [];
}

public class BaseCode : BaseEntity
{
    public Guid GroupId { get; set; }
    public BaseCodeGroup Group { get; set; } = null!;
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? Extra1 { get; set; }
    public string? Extra2 { get; set; }
    public int SortOrder { get; set; } = 0;
    public bool IsDefault { get; set; } = false;
    public bool IsActive { get; set; } = true;
}
