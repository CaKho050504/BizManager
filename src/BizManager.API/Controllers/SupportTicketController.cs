using BizManager.Domain.Entities;
using BizManager.Infrastructure.Data;
using BizManager.API.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/tickets")]
[Authorize]
public class SupportTicketController(AppDbContext db) : ControllerBase
{
    // ── Helper: Lấy CustomerId & thông tin User đang đăng nhập ──────────────────
    private async Task<(Guid? customerId, Guid userId, string fullName)> GetCurrentUserDetails()
    {
        var username = User.Identity?.Name;
        if (string.IsNullOrEmpty(username)) return (null, Guid.Empty, "system");

        var user = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Username == username);
        
        if (user == null) return (null, Guid.Empty, "system");
        return (user.CustomerId, user.Id, user.FullName);
    }

    // ==============================================================================
    // ── GÓC NHÌN NỘI BỘ (INTERNAL - CHO NHÂN VIÊN DOANH NGHIỆP) ───────────────────
    // ==============================================================================

    [HttpGet]
    [RequirePermission("report.view")] // Nhân viên xem báo cáo/hỗ trợ chung
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] string? priority,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var q = db.SupportTickets.Include(t => t.Customer).AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            q = q.Where(t => t.Subject.Contains(s) || t.Customer.Name.Contains(s));
        }

        if (Enum.TryParse<TicketStatus>(status, out var statusEnum))
            q = q.Where(t => t.Status == statusEnum);

        if (Enum.TryParse<TicketPriority>(priority, out var priorityEnum))
            q = q.Where(t => t.Priority == priorityEnum);

        var total = await q.CountAsync();
        var items = await q
            .OrderByDescending(t => t.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(t => new
            {
                t.Id,
                t.Subject,
                customerId = t.CustomerId,
                customerName = t.Customer.Name,
                priority = t.Priority.ToString(),
                status = t.Status.ToString(),
                t.CreatedAt
            })
            .ToListAsync();

        return Ok(new { total, page, pageSize, items });
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id)
    {
        var (customerId, _, _) = await GetCurrentUserDetails();
        
        // Nếu là khách hàng đăng nhập, bắt buộc ticket phải thuộc về chính họ
        var query = db.SupportTickets
            .Include(t => t.Customer)
            .Include(t => t.Comments.OrderBy(c => c.CreatedAt))
                .ThenInclude(c => c.User)
            .AsQueryable();

        if (customerId.HasValue)
        {
            query = query.Where(t => t.CustomerId == customerId.Value);
        }

        var ticket = await query.Where(t => t.Id == id).FirstOrDefaultAsync();
        if (ticket == null) return NotFound();

        return Ok(new
        {
            ticket.Id,
            ticket.Subject,
            ticket.Description,
            customerId = ticket.CustomerId,
            customerName = ticket.Customer.Name,
            priority = ticket.Priority.ToString(),
            status = ticket.Status.ToString(),
            ticket.CreatedAt,
            comments = ticket.Comments.Select(c => new
            {
                c.Id,
                c.Content,
                c.IsCustomerReply,
                authorName = c.IsCustomerReply ? c.AuthorName : (c.User != null ? c.User.FullName : "System"),
                avatarUrl = c.IsCustomerReply ? null : (c.User != null ? c.User.AvatarUrl : null),
                c.CreatedAt
            })
        });
    }

    [HttpPatch("{id:guid}/status")]
    [RequirePermission("project.edit")] // Chỉ nhân viên được sửa status
    public async Task<IActionResult> UpdateStatus(Guid id, [FromBody] TicketStatusUpdateDto dto)
    {
        var ticket = await db.SupportTickets.FindAsync(id);
        if (ticket == null) return NotFound();

        if (!Enum.TryParse<TicketStatus>(dto.Status, out var statusEnum))
            return BadRequest(new { message = "Trạng thái không hợp lệ." });

        ticket.Status = statusEnum;
        ticket.ModifiedAt = DateTime.UtcNow;
        ticket.ModifiedBy = User.Identity?.Name ?? "system";

        await db.SaveChangesAsync();
        return Ok(new { ticket.Id, status = ticket.Status.ToString() });
    }

    // ==============================================================================
    // ── GÓC NHÌN KHÁCH HÀNG (CUSTOMER PORTAL - BẢO MẬT TUYỆT ĐỐI) ──────────────────
    // ==============================================================================

    [HttpGet("/api/portal/tickets")]
    public async Task<IActionResult> GetPortalList()
    {
        var (customerId, _, _) = await GetCurrentUserDetails();
        if (customerId == null) return Forbid(); // Bắt buộc phải là khách hàng

        var items = await db.SupportTickets
            .Where(t => t.CustomerId == customerId.Value)
            .OrderByDescending(t => t.CreatedAt)
            .Select(t => new
            {
                t.Id,
                t.Subject,
                priority = t.Priority.ToString(),
                status = t.Status.ToString(),
                t.CreatedAt
            })
            .ToListAsync();

        return Ok(items);
    }

    [HttpPost("/api/portal/tickets")]
    public async Task<IActionResult> CreatePortal([FromBody] TicketCreateDto dto)
    {
        var (customerId, _, _) = await GetCurrentUserDetails();
        if (customerId == null) return Forbid();

        if (!Enum.TryParse<TicketPriority>(dto.Priority, out var priorityEnum))
            priorityEnum = TicketPriority.Medium;

        var ticket = new SupportTicket
        {
            CustomerId = customerId.Value,
            Subject = dto.Subject.Trim(),
            Description = dto.Description.Trim(),
            Priority = priorityEnum,
            Status = TicketStatus.Open,
            CreatedBy = User.Identity?.Name ?? "customer"
        };

        db.SupportTickets.Add(ticket);
        await db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById), new { id = ticket.Id }, new { ticket.Id, ticket.Subject });
    }

    // ==============================================================================
    // ── COMMENT TRAO ĐỔI (CHUNG CHO CẢ HAI PHÍA) ──────────────────────────────────
    // ==============================================================================

    [HttpPost("{id:guid}/comments")]
    public async Task<IActionResult> AddComment(Guid id, [FromBody] CommentCreateDto dto)
    {
        var (customerId, userId, fullName) = await GetCurrentUserDetails();
        
        var ticket = await db.SupportTickets.FirstOrDefaultAsync(t => t.Id == id);
        if (ticket == null) return NotFound();

        // Bảo mật: Nếu là khách hàng, chỉ được comment vào ticket của chính họ
        if (customerId.HasValue && ticket.CustomerId != customerId.Value)
        {
            return Forbid();
        }

        var comment = new SupportTicketComment
        {
            TicketId = id,
            Content = dto.Content.Trim(),
            IsCustomerReply = customerId.HasValue,
            UserId = customerId.HasValue ? null : userId,
            AuthorName = customerId.HasValue ? fullName : null,
            CreatedBy = User.Identity?.Name ?? "system"
        };

        db.SupportTicketComments.Add(comment);
        
        // Tự động chuyển trạng thái ticket
        if (customerId.HasValue)
        {
            // Nếu khách hàng trả lời, chuyển thành Open/InProgress để nhân viên chú ý
            if (ticket.Status == TicketStatus.Resolved) 
                ticket.Status = TicketStatus.InProgress;
        }
        else
        {
            // Nếu nhân viên trả lời, giữ nguyên InProgress hoặc Open
        }

        await db.SaveChangesAsync();
        return Ok(new
        {
            comment.Id,
            comment.Content,
            comment.IsCustomerReply,
            authorName = comment.IsCustomerReply ? comment.AuthorName : fullName,
            comment.CreatedAt
        });
    }
}

// ── DTOs ───────────────────────────────────────────────────────────────────────

public record TicketCreateDto(
    string Subject,
    string Description,
    string Priority
);

public record TicketStatusUpdateDto(string Status);

public record CommentCreateDto(string Content);
