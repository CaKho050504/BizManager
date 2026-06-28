using BizManager.Infrastructure.Data.Legacy;
using BizManager.API.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/seo/keywords")]
[Authorize]
[RequirePermission("seo.keyword.view")]
public class SeoKeywordController(LegacyDbContext legacy) : ControllerBase
{
    [HttpGet("stats")]
    public async Task<IActionResult> GetStats()
    {
        var total = await legacy.TSeoKeywords.CountAsync();
        var ranked = await legacy.TSeoKeywords.CountAsync(k => k.Current_Index != null && k.Current_Index > 0);
        var top3 = await legacy.TSeoKeywords.CountAsync(k => k.Current_Index != null && k.Current_Index > 0 && k.Current_Index <= 3);
        var top4to10 = await legacy.TSeoKeywords.CountAsync(k => k.Current_Index >= 4 && k.Current_Index <= 10);
        var top11to20 = await legacy.TSeoKeywords.CountAsync(k => k.Current_Index >= 11 && k.Current_Index <= 20);
        var top21to50 = await legacy.TSeoKeywords.CountAsync(k => k.Current_Index >= 21 && k.Current_Index <= 50);
        var top51to100 = await legacy.TSeoKeywords.CountAsync(k => k.Current_Index >= 51 && k.Current_Index <= 100);

        return Ok(new
        {
            keywords = new
            {
                total,
                ranked,
                unranked = total - ranked,
                top3,
                top4to10,
                top11to20,
                top21to50,
                top51to100,
            },
        });
    }

    [HttpGet("groups")]
    public async Task<IActionResult> GetGroups()
    {
        var rows = await legacy.TSeoKeywords
            .GroupBy(k => string.IsNullOrWhiteSpace(k.Phan_Nhom) ? "Chua phan nhom" : k.Phan_Nhom!)
            .Select(g => new
            {
                group = g.Key,
                total = g.Count(),
                ranked = g.Count(k => k.Current_Index != null && k.Current_Index > 0),
                unranked = g.Count(k => k.Current_Index == null || k.Current_Index <= 0),
            })
            .OrderByDescending(x => x.total)
            .ThenBy(x => x.group)
            .ToListAsync();

        return Ok(rows);
    }

    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] int?    seoId,
        [FromQuery] int?    customerId,
        [FromQuery] int?    minRanking,
        [FromQuery] int?    maxRanking,
        [FromQuery] string? sortBy,
        [FromQuery] string? sortDir,
        [FromQuery] int page     = 1,
        [FromQuery] int pageSize = 20)
    {
        var q = legacy.TSeoKeywords.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
            q = q.Where(k => k.Keyword != null && k.Keyword.Contains(search));

        if (!string.IsNullOrWhiteSpace(status))
        {
            if (status.Equals("Active", StringComparison.OrdinalIgnoreCase))
                q = q.Where(k => k.Status == 1);
            else
                q = q.Where(k => k.Status != 1);
        }

        if (seoId.HasValue)
            q = q.Where(k => k.SEO_ID == seoId.Value);

        // Lọc theo khách hàng: TProject.CustomerID → TProject.ProjectID = SEO_ID
        if (customerId.HasValue)
        {
            var projectIds = await legacy.TProjects.AsNoTracking()
                .Where(p => p.CustomerID == customerId.Value)
                .Select(p => p.ProjectID)
                .ToListAsync();
            q = q.Where(k => k.SEO_ID.HasValue && projectIds.Contains(k.SEO_ID.Value));
        }

        if (minRanking.HasValue) q = q.Where(k => k.Current_Index >= minRanking.Value);
        if (maxRanking.HasValue) q = q.Where(k => k.Current_Index <= maxRanking.Value);

        var desc = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        q = sortBy?.ToLowerInvariant() switch
        {
            "keyword"  => desc ? q.OrderByDescending(k => k.Keyword)        : q.OrderBy(k => k.Keyword),
            "rank"     => desc ? q.OrderByDescending(k => k.Current_Index)  : q.OrderBy(k => k.Current_Index),
            "customer" => desc ? q.OrderByDescending(k => k.SEO_ID)         : q.OrderBy(k => k.SEO_ID),
            _          => desc ? q.OrderByDescending(k => k.Create_Date)    : q.OrderBy(k => k.Create_Date),
        };

        var total = await q.CountAsync();
        var rawItems = await q
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(k => new
            {
                k.ID_Keyword, k.Keyword, k.Phan_Nhom, k.Status,
                k.Current_Index, k.Last_Index, k.Link, k.Chi_Phi,
                k.SEO_ID, k.Create_Date, k.Last_Index_Date,
            })
            .ToListAsync();

        // Lấy thông tin Project + Customer để hiển thị
        var seoIds = rawItems.Where(k => k.SEO_ID.HasValue).Select(k => k.SEO_ID!.Value).Distinct().ToList();
        var projects = await legacy.TProjects.AsNoTracking()
            .Where(p => seoIds.Contains(p.ProjectID))
            .Select(p => new { p.ProjectID, p.Name, p.Domain, p.CustomerID })
            .ToListAsync();

        // TProject.CustomerID (int) no longer maps to TCustomer.Id (Guid) — customer info unavailable.
        var projMap = projects.ToDictionary(p => p.ProjectID);

        var items = rawItems.Select(k =>
        {
            projMap.TryGetValue(k.SEO_ID ?? -1, out var proj);
            return new
            {
                id           = k.ID_Keyword,
                keyword      = k.Keyword,
                group        = k.Phan_Nhom,
                status       = k.Status == 1 ? "Active" : "Inactive",
                currentRank  = k.Current_Index,
                lastRank     = k.Last_Index,
                link         = k.Link,
                cost         = k.Chi_Phi,
                seoId        = k.SEO_ID,
                projectName  = proj?.Name,
                domain       = proj?.Domain,
                customerId   = proj?.CustomerID,
                customerName = (string?)null,
                customerCode = (string?)null,
                createdAt    = k.Create_Date,
                lastIndexAt  = k.Last_Index_Date,
            };
        }).ToList();

        return Ok(new { total, page, pageSize, items });
    }

    // Lấy keyword theo khách hàng (dùng trong form tạo bài viết)
    [HttpGet("by-customer/{customerId:int}")]
    public async Task<IActionResult> GetByCustomer(int customerId)
    {
        var projectIds = await legacy.TProjects.AsNoTracking()
            .Where(p => p.CustomerID == customerId)
            .Select(p => new { p.ProjectID, p.Name, p.Domain })
            .ToListAsync();

        var pids = projectIds.Select(p => p.ProjectID).ToList();
        var keywords = await legacy.TSeoKeywords.AsNoTracking()
            .Where(k => k.SEO_ID.HasValue && pids.Contains(k.SEO_ID.Value))
            .OrderBy(k => k.Keyword)
            .Select(k => new { id = k.ID_Keyword, keyword = k.Keyword, seoId = k.SEO_ID })
            .ToListAsync();

        var projMap = projectIds.ToDictionary(p => p.ProjectID);
        var result = keywords.Select(k =>
        {
            projMap.TryGetValue(k.seoId ?? -1, out var proj);
            return new { k.id, k.keyword, k.seoId, projectName = proj?.Name, domain = proj?.Domain };
        }).ToList();

        return Ok(result);
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        var k = await legacy.TSeoKeywords.AsNoTracking()
            .FirstOrDefaultAsync(x => x.ID_Keyword == id);
        if (k == null) return NotFound();

        // Lấy thông tin project + customer
        object? projInfo = null;
        if (k.SEO_ID.HasValue)
        {
            var proj = await legacy.TProjects.AsNoTracking()
                .Where(p => p.ProjectID == k.SEO_ID.Value)
                .Select(p => new { p.ProjectID, p.Name, p.Domain, p.CustomerID })
                .FirstOrDefaultAsync();

            if (proj != null)
            {
                // TProject.CustomerID (int) no longer maps to TCustomer.Id (Guid) — skip customer lookup.
                projInfo = new { proj.ProjectID, proj.Name, proj.Domain, proj.CustomerID, customerName = (string?)null };
            }
        }

        return Ok(new
        {
            id         = k.ID_Keyword,
            keyword    = k.Keyword,
            group      = k.Phan_Nhom,
            status     = k.Status == 1 ? "Active" : "Inactive",
            currentRank = k.Current_Index,
            lastRank   = k.Last_Index,
            link       = k.Link,
            cost       = k.Chi_Phi,
            seoId      = k.SEO_ID,
            project    = projInfo,
            createdAt  = k.Create_Date,
        });
    }

    [HttpPost]
    [RequirePermission("seo.keyword.create")]
    public async Task<IActionResult> Create([FromBody] SeoKeywordUpsertDto dto)
    {
        var keyword = new TSeoKeyword
        {
            Keyword     = dto.Keyword.Trim(),
            Phan_Nhom   = dto.Group,
            Status      = dto.Status == "Active" ? 1 : 0,
            Link        = dto.Link,
            Chi_Phi     = dto.Cost,
            SEO_ID      = dto.SeoId,
            Create_Date = DateTime.Now,
        };
        legacy.TSeoKeywords.Add(keyword);
        await legacy.SaveChangesAsync();
        return Ok(new { id = keyword.ID_Keyword });
    }

    [HttpPut("{id:int}")]
    [RequirePermission("seo.keyword.edit")]
    public async Task<IActionResult> Update(int id, [FromBody] SeoKeywordUpsertDto dto)
    {
        var keyword = await legacy.TSeoKeywords.FindAsync(id);
        if (keyword == null) return NotFound();

        keyword.Keyword   = dto.Keyword.Trim();
        keyword.Phan_Nhom = dto.Group;
        keyword.Status    = dto.Status == "Active" ? 1 : 0;
        keyword.Link      = dto.Link;
        keyword.Chi_Phi   = dto.Cost;
        keyword.SEO_ID    = dto.SeoId;

        await legacy.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:int}")]
    [RequirePermission("seo.keyword.delete")]
    public async Task<IActionResult> Delete(int id)
    {
        var keyword = await legacy.TSeoKeywords.FindAsync(id);
        if (keyword == null) return NotFound();
        legacy.TSeoKeywords.Remove(keyword);
        await legacy.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("categories")]
    public async Task<IActionResult> GetCategories()
    {
        var cats = await legacy.TSeoCategoryBaiViets
            .Where(c => c.Status == null || c.Status != 0)
            .OrderBy(c => c.Name)
            .Select(c => new { id = c.ID, name = c.Name, slug = c.Slug })
            .ToListAsync();
        return Ok(cats);
    }
}

public record SeoKeywordUpsertDto(
    string   Keyword,
    string?  Group,
    string?  Status,
    string?  Link,
    decimal? Cost,
    int?     SeoId       // = TProject.ProjectID
);
