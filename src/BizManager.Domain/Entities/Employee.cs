using BizManager.Domain.Common;

namespace BizManager.Domain.Entities;

public class Employee : BaseEntity
{
    public string Code { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public string? Address { get; set; }
    public DateTime? Birthday { get; set; }
    public string? Gender { get; set; }
    public string? Position { get; set; }
    public string? Department { get; set; }
    public DateTime? HireDate { get; set; }
    public DateTime? LeaveDate { get; set; }
    public bool IsActive { get; set; } = true;
    public string? AvatarUrl { get; set; }
    public string? Note { get; set; }

    public Guid? UserId { get; set; }
    public User? User { get; set; }

    public Guid? AreaId { get; set; }
    public Area? Area { get; set; }

    public ICollection<CustomerActivity> Activities { get; set; } = [];
}
