using BizManager.Domain.Common;

namespace BizManager.Domain.Entities;

public enum ProjectStatus
{
    Planning,
    InProgress,
    Suspended,
    Completed
}

public enum ProjectTaskStatus
{
    Todo,
    InProgress,
    Review,
    Done
}

public enum TicketPriority
{
    Low,
    Medium,
    High,
    Urgent
}

public enum TicketStatus
{
    Open,
    InProgress,
    Resolved,
    Closed
}

public class Project : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    
    public Guid CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    
    public Guid? ContractId { get; set; }
    public Contract? Contract { get; set; }
    
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public int Progress { get; set; } = 0; // 0 - 100
    public ProjectStatus Status { get; set; } = ProjectStatus.Planning;
    
    public ICollection<ProjectTask> Tasks { get; set; } = [];
}

public class ProjectTask : BaseEntity
{
    public Guid? ProjectId { get; set; }
    public Project? Project { get; set; }

    // Link to legacy TProject (admin board)
    public int? LegacyProjectId { get; set; }

    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }

    public Guid? AssignedEmployeeId { get; set; }
    public Employee? AssignedEmployee { get; set; }

    public DateTime? DueDate { get; set; }
    public ProjectTaskStatus Status { get; set; } = ProjectTaskStatus.Todo;
    public bool VisibleToCustomer { get; set; } = true;
}

public class SupportTicket : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    
    public string Subject { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    
    public TicketPriority Priority { get; set; } = TicketPriority.Medium;
    public TicketStatus Status { get; set; } = TicketStatus.Open;
    
    public ICollection<SupportTicketComment> Comments { get; set; } = [];
}

public class SupportTicketComment : BaseEntity
{
    public Guid TicketId { get; set; }
    public SupportTicket Ticket { get; set; } = null!;
    
    public string Content { get; set; } = string.Empty;
    
    public Guid? UserId { get; set; }
    public User? User { get; set; }
    
    // Nếu là bình luận từ phía khách hàng (đăng nhập bằng tài khoản Customer)
    public bool IsCustomerReply { get; set; } = false;
    public string? AuthorName { get; set; }
}
