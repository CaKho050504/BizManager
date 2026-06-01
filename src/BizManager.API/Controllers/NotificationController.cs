using System.Security.Claims;
using BizManager.Infrastructure.Data.Legacy;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Authorize]
[Route("api/notifications")]
public class NotificationController(LegacyDbContext legacy) : ControllerBase
{
    // ── Lấy UserID từ JWT (stable int từ USERS.ID) ────────────────────────────
    private int CurrentUserId()
    {
        var val = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(val, out var guid)) return 0;
        return BitConverter.ToInt32(guid.ToByteArray(), 0);
    }

    // ── GET: Sinh thông báo động + check trạng thái đã đọc ───────────────────
    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] bool? unreadOnly,
        [FromQuery] int pageSize = 10)
    {
        var userId = CurrentUserId();
        var now    = DateTime.Now;

        // Lấy tất cả key đã đọc của user này
        var readKeys = await legacy.TBizNotificationReads
            .Where(r => r.UserID == userId)
            .Select(r => r.NotifKey)
            .ToHashSetAsync();

        var items = new List<NotifItem>();

        // ── 1. Hợp đồng hết hạn HÔM NAY ──────────────────────────────────────
        var expiredToday = await legacy.TContracts.AsNoTracking()
            .Where(c => c.EndDate != null
                     && c.EndDate!.Value.Date == now.Date
                     && c.Status != 3)
            .Join(legacy.TCustomers.AsNoTracking(),
                  c => c.CustomerID, cu => cu.CustomerID,
                  (c, cu) => new { c, cu.CustomerName })
            .Take(10).ToListAsync();

        foreach (var r in expiredToday)
        {
            var key = $"exp-today-{r.c.ContractID}";
            items.Add(new NotifItem(key,
                "🔴 Hợp đồng hết hạn hôm nay",
                $"HĐ {r.c.ContractCode ?? $"#{r.c.ContractID}"} — {r.CustomerName} hết hạn hôm nay.",
                "contract_expired", "/contracts",
                now, readKeys.Contains(key)));
        }

        // ── 2. Hợp đồng sắp hết hạn ≤ 30 ngày ───────────────────────────────
        var soonExpire = await legacy.TContracts.AsNoTracking()
            .Where(c => c.EndDate != null
                     && c.EndDate!.Value > now
                     && c.EndDate!.Value <= now.AddDays(30)
                     && c.Status != 3)
            .Join(legacy.TCustomers.AsNoTracking(),
                  c => c.CustomerID, cu => cu.CustomerID,
                  (c, cu) => new { c, cu.CustomerName })
            .OrderBy(r => r.c.EndDate)
            .Take(15).ToListAsync();

        foreach (var r in soonExpire)
        {
            var d   = (int)(r.c.EndDate!.Value - now).TotalDays;
            var key = $"exp-soon-{r.c.ContractID}";
            items.Add(new NotifItem(key,
                d <= 7 ? $"⚠ Sắp hết hạn — còn {d} ngày" : $"Hợp đồng hết hạn sau {d} ngày",
                $"HĐ {r.c.ContractCode ?? $"#{r.c.ContractID}"} — {r.CustomerName} (hết hạn {r.c.EndDate!.Value:dd/MM/yyyy}).",
                d <= 7 ? "warning" : "info", "/contracts",
                now.AddSeconds(-d * 60), readKeys.Contains(key)));
        }

        // ── 3. Dự án quá hạn ─────────────────────────────────────────────────
        var overdueProjects = await legacy.TProjects.AsNoTracking()
            .Where(p => p.EndDate != null
                     && p.EndDate!.Value < now
                     && p.Status != 2  // Completed
                     && p.Status != 4) // Cancelled
            .OrderBy(p => p.EndDate)
            .Take(8).ToListAsync();

        var projCustIds = overdueProjects
            .Where(p => p.CustomerID.HasValue)
            .Select(p => (long)p.CustomerID!.Value).Distinct().ToList();
        var projCustMap = await legacy.TCustomers.AsNoTracking()
            .Where(c => projCustIds.Contains(c.CustomerID))
            .ToDictionaryAsync(c => (int)c.CustomerID, c => c.CustomerName);

        foreach (var p in overdueProjects)
        {
            var days    = (int)(now - p.EndDate!.Value).TotalDays;
            var cName   = p.CustomerID.HasValue && projCustMap.TryGetValue(p.CustomerID.Value, out var cn) ? $" ({cn})" : "";
            var key     = $"overdue-proj-{p.ProjectID}";
            items.Add(new NotifItem(key,
                $"📋 Dự án quá hạn {days} ngày",
                $"\"{p.Name}\"{cName} quá hạn {days} ngày — cần cập nhật trạng thái.",
                "project_overdue", "/projects",
                now.AddDays(-1), readKeys.Contains(key)));
        }

        // ── 4. Khách hàng mới trong 7 ngày ───────────────────────────────────
        var newCustomers = await legacy.TCustomers.AsNoTracking()
            .Where(c => c.RegDate != null && c.RegDate!.Value >= now.AddDays(-7))
            .OrderByDescending(c => c.RegDate)
            .Take(5).ToListAsync();

        foreach (var c in newCustomers)
        {
            var key = $"new-cust-{c.CustomerID}";
            items.Add(new NotifItem(key,
                "👤 Khách hàng mới",
                $"{c.CustomerName} vừa được thêm vào hệ thống CRM.",
                "new_customer", "/crm",
                c.RegDate!.Value, readKeys.Contains(key)));
        }

        // ── 5. Hợp đồng mới trong 7 ngày ─────────────────────────────────────
        var newContracts = await legacy.TContracts.AsNoTracking()
            .Where(c => c.Create_Date != null && c.Create_Date!.Value >= now.AddDays(-7))
            .Join(legacy.TCustomers.AsNoTracking(),
                  c => c.CustomerID, cu => cu.CustomerID,
                  (c, cu) => new { c, cu.CustomerName })
            .OrderByDescending(r => r.c.Create_Date)
            .Take(5).ToListAsync();

        foreach (var r in newContracts)
        {
            var key = $"new-contract-{r.c.ContractID}";
            items.Add(new NotifItem(key,
                "📄 Hợp đồng mới",
                $"HĐ {r.c.ContractCode ?? $"#{r.c.ContractID}"} của {r.CustomerName} vừa được tạo.",
                "new_contract", "/contracts",
                r.c.Create_Date!.Value, readKeys.Contains(key)));
        }

        // ── Sort: chưa đọc + mới nhất lên đầu ────────────────────────────────
        var sorted = items
            .OrderBy(n => n.IsRead)
            .ThenByDescending(n => n.CreatedAt)
            .ToList();

        if (unreadOnly == true)
            sorted = sorted.Where(n => !n.IsRead).ToList();

        return Ok(new
        {
            total    = sorted.Count,
            unread   = sorted.Count(n => !n.IsRead),
            page     = 1,
            pageSize,
            items    = sorted.Take(pageSize).Select(MapResponse),
        });
    }

    // ── PUT: Mark 1 thông báo đã đọc ─────────────────────────────────────────
    [HttpPut("{id}/read")]
    public async Task<IActionResult> MarkRead(string id)
    {
        var userId = CurrentUserId();
        if (userId == 0) return Unauthorized();

        var exists = await legacy.TBizNotificationReads
            .AnyAsync(r => r.UserID == userId && r.NotifKey == id);

        if (!exists)
        {
            legacy.TBizNotificationReads.Add(new TBizNotificationRead
            {
                UserID   = userId,
                NotifKey = id,
                ReadAt   = DateTime.Now,
            });
            await legacy.SaveChangesAsync();
        }

        return Ok(new { id, isRead = true });
    }

    // ── PUT: Mark tất cả đã đọc ───────────────────────────────────────────────
    [HttpPut("read-all")]
    public async Task<IActionResult> MarkAllRead()
    {
        var userId = CurrentUserId();
        if (userId == 0) return Unauthorized();

        // Lấy tất cả notification keys hiện tại
        var allKeys = await BuildAllKeys();
        var now     = DateTime.Now;

        var existingKeys = await legacy.TBizNotificationReads
            .Where(r => r.UserID == userId)
            .Select(r => r.NotifKey)
            .ToHashSetAsync();

        foreach (var key in allKeys.Where(k => !existingKeys.Contains(k)))
        {
            legacy.TBizNotificationReads.Add(new TBizNotificationRead
            {
                UserID   = userId,
                NotifKey = key,
                ReadAt   = now,
            });
        }

        await legacy.SaveChangesAsync();
        return Ok(new { message = "Đã đánh dấu tất cả đã đọc." });
    }

    // ── DELETE: Dismiss (đánh dấu đã đọc = xóa hiển thị) ─────────────────────
    [HttpDelete("{id}")]
    public async Task<IActionResult> Dismiss(string id)
    {
        var userId = CurrentUserId();
        var record = await legacy.TBizNotificationReads
            .FirstOrDefaultAsync(r => r.UserID == userId && r.NotifKey == id);

        if (record == null)
        {
            legacy.TBizNotificationReads.Add(new TBizNotificationRead
            {
                UserID   = userId,
                NotifKey = id,
                ReadAt   = DateTime.Now,
            });
            await legacy.SaveChangesAsync();
        }

        return Ok(new { id, deleted = true });
    }

    [HttpGet("unread-count")]
    public async Task<IActionResult> GetUnreadCount()
    {
        var result = (await GetList(unreadOnly: false, pageSize: 999)) as OkObjectResult;
        var unread = result?.Value?.GetType().GetProperty("unread")?.GetValue(result.Value) ?? 0;
        return Ok(new { count = unread });
    }

    [HttpPost]
    public IActionResult Create() => StatusCode(501, new { message = "Không hỗ trợ tạo thông báo thủ công." });

    // ── Helper: tập hợp tất cả keys hiện tại ────────────────────────────────
    private async Task<List<string>> BuildAllKeys()
    {
        var now  = DateTime.Now;
        var keys = new List<string>();

        var expToday = await legacy.TContracts.AsNoTracking()
            .Where(c => c.EndDate != null && c.EndDate!.Value.Date == now.Date && c.Status != 3)
            .Select(c => c.ContractID).ToListAsync();
        keys.AddRange(expToday.Select(id => $"exp-today-{id}"));

        var expSoon = await legacy.TContracts.AsNoTracking()
            .Where(c => c.EndDate != null && c.EndDate!.Value > now && c.EndDate!.Value <= now.AddDays(30) && c.Status != 3)
            .Select(c => c.ContractID).ToListAsync();
        keys.AddRange(expSoon.Select(id => $"exp-soon-{id}"));

        var overdue = await legacy.TProjects.AsNoTracking()
            .Where(p => p.EndDate != null && p.EndDate!.Value < now && p.Status != 2 && p.Status != 4)
            .Select(p => p.ProjectID).ToListAsync();
        keys.AddRange(overdue.Select(id => $"overdue-proj-{id}"));

        var newCust = await legacy.TCustomers.AsNoTracking()
            .Where(c => c.RegDate != null && c.RegDate!.Value >= now.AddDays(-7))
            .Select(c => c.CustomerID).ToListAsync();
        keys.AddRange(newCust.Select(id => $"new-cust-{id}"));

        var newContr = await legacy.TContracts.AsNoTracking()
            .Where(c => c.Create_Date != null && c.Create_Date!.Value >= now.AddDays(-7))
            .Select(c => c.ContractID).ToListAsync();
        keys.AddRange(newContr.Select(id => $"new-contract-{id}"));

        return keys;
    }

    private static object MapResponse(NotifItem n) => new
    {
        id        = n.Key,
        title     = n.Title,
        content   = n.Content,
        type      = n.Type,
        isRead    = n.IsRead,
        linkUrl   = n.LinkUrl,
        createdAt = n.CreatedAt,
    };
}

// ── Internal record ────────────────────────────────────────────────────────────
sealed record NotifItem(
    string   Key,
    string   Title,
    string   Content,
    string   Type,
    string   LinkUrl,
    DateTime CreatedAt,
    bool     IsRead
);

public record NotificationCreateDto(
    Guid?  UserId,
    string Title,
    string Content,
    string? Type,
    string? LinkUrl,
    string? RelatedEntityType,
    Guid?  RelatedEntityId
);
