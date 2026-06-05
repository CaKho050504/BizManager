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

    private bool TryGetCustomerId(out long customerId)
    {
        customerId = 0;
        var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(claim, out var guid)) return false;
        var bytes = guid.ToByteArray();
        if (bytes[15] != 0x7f) return false;
        customerId = BitConverter.ToInt64(bytes, 0);
        return true;
    }

    // ── GET: Sinh thông báo động + check trạng thái đã đọc ───────────────────
    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] bool? unreadOnly,
        [FromQuery] int pageSize = 10)
    {
        var userId = CurrentUserId();
        var now    = DateTime.Now;

        // TBIZ_NotificationRead không tồn tại trong 01_XMS — bỏ qua
        var readKeys = new HashSet<string>();

        var items = new List<NotifItem>();

        if (TryGetCustomerId(out var customerId))
        {
            // ─── PHÂN HỆ DÀNH CHO KHÁCH HÀNG (CUSTOMER PORTAL) ───
            
            // 1. Hợp đồng của chính họ hết hạn HÔM NAY
            var expiredToday = await legacy.TContracts.AsNoTracking()
                .Where(c => c.EndDate != null
                         && c.EndDate!.Value.Date == now.Date
                         && c.Status != 3
                         && c.CustomerID == customerId)
                .Select(c => new { c, CustomerName = "" })
                .Take(10).ToListAsync();

            foreach (var r in expiredToday)
            {
                var key = $"exp-today-{r.c.ContractID}";
                items.Add(new NotifItem(key,
                    "🔴 Hợp đồng hết hạn hôm nay",
                    $"Hợp đồng của bạn HĐ {r.c.ContractCode ?? $"#{r.c.ContractID}"} hết hạn hôm nay.",
                    "contract_expired", "/portal/seo/keywords",
                    now, readKeys.Contains(key)));
            }

            // 2. Hợp đồng của chính họ sắp hết hạn ≤ 30 ngày
            var soonExpire = await legacy.TContracts.AsNoTracking()
                .Where(c => c.EndDate != null
                         && c.EndDate!.Value > now
                         && c.EndDate!.Value <= now.AddDays(30)
                         && c.Status != 3
                         && c.CustomerID == customerId)
                .Select(c => new { c, CustomerName = "" })
                .OrderBy(r => r.c.EndDate)
                .Take(15).ToListAsync();

            foreach (var r in soonExpire)
            {
                var d   = (int)(r.c.EndDate!.Value - now).TotalDays;
                var key = $"exp-soon-{r.c.ContractID}";
                items.Add(new NotifItem(key,
                    d <= 7 ? $"⚠ Hợp đồng sắp hết hạn — còn {d} ngày" : $"Hợp đồng hết hạn sau {d} ngày",
                    $"Hợp đồng HĐ {r.c.ContractCode ?? $"#{r.c.ContractID}"} hết hạn vào ngày {r.c.EndDate!.Value:dd/MM/yyyy}.",
                    d <= 7 ? "warning" : "info", "/portal/seo/keywords",
                    now.AddSeconds(-d * 60), readKeys.Contains(key)));
            }

            // 3. Dự án của chính họ quá hạn
            var overdueProjects = await legacy.TProjects.AsNoTracking()
                .Where(p => p.EndDate != null
                         && p.EndDate!.Value < now
                         && p.Status != 2  // Completed
                         && p.Status != 4  // Cancelled
                         && p.CustomerID == (int)customerId)
                .OrderBy(p => p.EndDate)
                .Take(8).ToListAsync();

            foreach (var p in overdueProjects)
            {
                var days    = (int)(now - p.EndDate!.Value).TotalDays;
                var key     = $"overdue-proj-{p.ProjectID}";
                items.Add(new NotifItem(key,
                    $"📋 Dự án quá hạn {days} ngày",
                    $"Dự án SEO \"{p.Name}\" quá hạn {days} ngày — đang được thực hiện, hãy liên hệ kỹ thuật để cập nhật.",
                    "project_overdue", "/portal/seo/keywords",
                    now.AddDays(-1), readKeys.Contains(key)));
            }

            // 4. Bài viết SEO chờ duyệt
            var projectIds = await legacy.TProjects.AsNoTracking()
                .Where(p => p.CustomerID == (int)customerId)
                .Select(p => p.ProjectID)
                .ToListAsync();
            
            if (projectIds.Count > 0)
            {
                var keywordIds = await legacy.TSeoKeywords.AsNoTracking()
                    .Where(k => k.SEO_ID.HasValue && projectIds.Contains(k.SEO_ID.Value))
                    .Select(k => k.ID_Keyword)
                    .ToListAsync();
                
                if (keywordIds.Count > 0)
                {
                    var pendingArticles = await legacy.TSeoBaiViets.AsNoTracking()
                        .Where(a => a.ID_Keyword.HasValue && keywordIds.Contains(a.ID_Keyword.Value) && a.Status == 2) // Chờ duyệt
                        .OrderByDescending(a => a.Create_Date)
                        .Take(10).ToListAsync();

                    foreach (var a in pendingArticles)
                    {
                        var key = $"pending-article-{a.ID_BaiViet}";
                        items.Add(new NotifItem(key,
                            "📝 Bài viết mới chờ bạn duyệt",
                            $"Bài viết \"{a.Title}\" đang chờ bạn kiểm tra và duyệt để xuất bản.",
                            "warning", "/portal/seo/articles",
                            a.Create_Date ?? now, readKeys.Contains(key)));
                    }
                }
            }
        }
        else
        {
            // ─── PHÂN HỆ DÀNH CHO ADMIN / EMPLOYEE (Logic cũ) ───
            
            // ── 1. Hợp đồng hết hạn HÔM NAY ──────────────────────────────────────
            var expiredToday = await legacy.TContracts.AsNoTracking()
                .Where(c => c.EndDate != null
                         && c.EndDate!.Value.Date == now.Date
                         && c.Status != 3)
                .Select(c => new { c, CustomerName = "" })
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
                .Select(c => new { c, CustomerName = "" })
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

            // TProject.CustomerID (int) no longer maps to TCustomer.Id (Guid) — skip customer name lookup.
            var projCustMap = new Dictionary<int, string>();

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
                .Where(c => c.RegDate >= now.AddDays(-7))
                .OrderByDescending(c => c.RegDate)
                .Take(5).ToListAsync();

            foreach (var c in newCustomers)
            {
                var key = $"new-cust-{c.CustomerID}";
                items.Add(new NotifItem(key,
                    "👤 Khách hàng mới",
                    $"{c.CustomerName} vừa được thêm vào hệ thống CRM.",
                    "new_customer", "/crm",
                    c.RegDate ?? now, readKeys.Contains(key)));
            }

            // ── 5. Hợp đồng mới trong 7 ngày ─────────────────────────────────────
            var newContracts = await legacy.TContracts.AsNoTracking()
                .Where(c => c.Create_Date != null && c.Create_Date!.Value >= now.AddDays(-7))
                .Select(c => new { c, CustomerName = "" })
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
    public IActionResult MarkRead(string id) => Ok(new { id, isRead = true });

    // ── PUT: Mark tất cả đã đọc ───────────────────────────────────────────────
    [HttpPut("read-all")]
    public IActionResult MarkAllRead() => Ok(new { message = "Đã đánh dấu tất cả đã đọc." });

    // ── DELETE: Dismiss ───────────────────────────────────────────────────────
    [HttpDelete("{id}")]
    public IActionResult Dismiss(string id) => Ok(new { id, deleted = true });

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
            .Where(c => c.RegDate >= now.AddDays(-7))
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
