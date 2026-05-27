using BizManager.Domain.Common;

namespace BizManager.Domain.Entities;

public class Notification : BaseEntity
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public string Type { get; set; } = "Info";
    public bool IsRead { get; set; } = false;
    public DateTime? ReadAt { get; set; }
    public string? LinkUrl { get; set; }
    public string? RelatedEntityType { get; set; }
    public Guid? RelatedEntityId { get; set; }
}

public class AuditLog : BaseEntity
{
    public string EntityType { get; set; } = string.Empty;
    public Guid EntityId { get; set; }
    public string Action { get; set; } = string.Empty;
    public string? OldValues { get; set; }
    public string? NewValues { get; set; }
    public string? ChangedFields { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public string? IpAddress { get; set; }
    public DateTime Timestamp { get; set; } = DateTime.UtcNow;
}

public class SystemSetting : BaseEntity
{
    public string Key { get; set; } = string.Empty;
    public string Value { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string Group { get; set; } = "General";
    public bool IsPublic { get; set; } = false;
}

public class FileAttachment : BaseEntity
{
    public string FileName { get; set; } = string.Empty;
    public string OriginalName { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public long FileSize { get; set; }
    public string StoragePath { get; set; } = string.Empty;
    public string EntityType { get; set; } = string.Empty;
    public Guid EntityId { get; set; }
    public string? Description { get; set; }

    public Guid? CustomerId { get; set; }
    public Customer? Customer { get; set; }
    public Guid? ContractId { get; set; }
    public Contract? Contract { get; set; }
}

public class ReportSendHistory : BaseEntity
{
    public string Recipients { get; set; } = string.Empty;   // JSON array of emails
    public string Sections { get; set; } = string.Empty;     // JSON array of section keys
    public string PeriodType { get; set; } = string.Empty;   // year/month/day/hour
    public string? ReportDate { get; set; }                  // ISO date string
    public bool Success { get; set; }
    public string? ErrorMessage { get; set; }
    public string SentBy { get; set; } = string.Empty;
}
