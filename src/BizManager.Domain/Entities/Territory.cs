using BizManager.Domain.Common;

namespace BizManager.Domain.Entities;

public class Region : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public ICollection<Territory> Territories { get; set; } = [];
}

public class Territory : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public Guid RegionId { get; set; }
    public Region Region { get; set; } = null!;
    public ICollection<SubTerritory> SubTerritories { get; set; } = [];
}

public class SubTerritory : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public Guid TerritoryId { get; set; }
    public Territory Territory { get; set; } = null!;
    public ICollection<Area> Areas { get; set; } = [];
}

public class Area : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public Guid SubTerritoryId { get; set; }
    public SubTerritory SubTerritory { get; set; } = null!;
    public ICollection<Customer> Customers { get; set; } = [];
}
