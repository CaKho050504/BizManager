using System.Security.Claims;
using BizManager.Domain.Entities;
using BizManager.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Authorize]
[Route("api/notifications")]
public class NotificationController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] bool? unreadOnly,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10)
    {
        var userId = CurrentUserId();
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var q = db.Notifications
            .AsNoTracking()
            .Where(n => n.UserId == userId);

        if (unreadOnly == true)
            q = q.Where(n => !n.IsRead);

        var total = await q.CountAsync();
        var unread = await db.Notifications.CountAsync(n => n.UserId == userId && !n.IsRead);
        var items = await q
            .OrderBy(n => n.IsRead)
            .ThenByDescending(n => n.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(n => new
            {
                n.Id,
                n.Title,
                n.Content,
                n.Type,
                n.IsRead,
                n.ReadAt,
                n.LinkUrl,
                n.RelatedEntityType,
                n.RelatedEntityId,
                n.CreatedAt,
            })
            .ToListAsync();

        return Ok(new { total, unread, page, pageSize, items });
    }

    [HttpGet("unread-count")]
    public async Task<IActionResult> GetUnreadCount()
    {
        var userId = CurrentUserId();
        var count = await db.Notifications.CountAsync(n => n.UserId == userId && !n.IsRead);
        return Ok(new { count });
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] NotificationCreateDto dto)
    {
        var userId = dto.UserId ?? CurrentUserId();
        var notification = new Notification
        {
            UserId = userId,
            Title = dto.Title.Trim(),
            Content = dto.Content.Trim(),
            Type = string.IsNullOrWhiteSpace(dto.Type) ? "Info" : dto.Type.Trim(),
            LinkUrl = dto.LinkUrl,
            RelatedEntityType = dto.RelatedEntityType,
            RelatedEntityId = dto.RelatedEntityId,
            CreatedBy = User.Identity?.Name ?? "system",
        };

        db.Notifications.Add(notification);
        await db.SaveChangesAsync();

        return Ok(new { notification.Id });
    }

    [HttpPut("{id:guid}/read")]
    public async Task<IActionResult> MarkRead(Guid id)
    {
        var notification = await FindOwnedNotification(id);
        if (notification == null)
            return NotFound();

        notification.IsRead = true;
        notification.ReadAt = DateTime.UtcNow;
        notification.ModifiedAt = DateTime.UtcNow;
        notification.ModifiedBy = User.Identity?.Name ?? "system";
        await db.SaveChangesAsync();

        return NoContent();
    }

    [HttpPut("read-all")]
    public async Task<IActionResult> MarkAllRead()
    {
        var userId = CurrentUserId();
        var notifications = await db.Notifications
            .Where(n => n.UserId == userId && !n.IsRead)
            .ToListAsync();

        foreach (var notification in notifications)
        {
            notification.IsRead = true;
            notification.ReadAt = DateTime.UtcNow;
            notification.ModifiedAt = DateTime.UtcNow;
            notification.ModifiedBy = User.Identity?.Name ?? "system";
        }

        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var notification = await FindOwnedNotification(id);
        if (notification == null)
            return NotFound();

        db.Notifications.Remove(notification);
        await db.SaveChangesAsync();
        return NoContent();
    }

    private Guid CurrentUserId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(raw, out var id)
            ? id
            : throw new UnauthorizedAccessException("Không xác định được người dùng");
    }

    private Task<Notification?> FindOwnedNotification(Guid id)
    {
        var userId = CurrentUserId();
        return db.Notifications.FirstOrDefaultAsync(n => n.Id == id && n.UserId == userId);
    }
}

public record NotificationCreateDto(
    Guid? UserId,
    string Title,
    string Content,
    string? Type,
    string? LinkUrl,
    string? RelatedEntityType,
    Guid? RelatedEntityId
);
