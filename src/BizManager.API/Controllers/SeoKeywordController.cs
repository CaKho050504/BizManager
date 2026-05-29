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
    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] int? seoId,
        [FromQuery] int? minRanking,
        [FromQuery] int? maxRanking,
        [FromQuery] string? sortBy,
        [FromQuery] string? sortDir,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var q = legacy.TSeoKeywords.AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
            q = q.Where(k => k.Keyword != null && k.Keyword.Contains(search));

        if (!string.IsNullOrWhiteSpace(status) && int.TryParse(status, out var statusInt))
            q = q.Where(k => k.Status == statusInt);

        if (seoId.HasValue)
            q = q.Where(k => k.SEO_ID == seoId.Value);

        if (minRanking.HasValue)
            q = q.Where(k => k.Current_Index >= minRanking.Value);
        if (maxRanking.HasValue)
            q = q.Where(k => k.Current_Index <= maxRanking.Value);

        var descending = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        q = sortBy?.ToLowerInvariant() switch
        {
            "keyword" => descending ? q.OrderByDescending(k => k.Keyword) : q.OrderBy(k => k.Keyword),
            "rank"    => descending ? q.OrderByDescending(k => k.Current_Index) : q.OrderBy(k => k.Current_Index),
            _         => descending ? q.OrderByDescending(k => k.Create_Date) : q.OrderBy(k => k.Create_Date),
        };

        var total = await q.CountAsync();
        var items = await q
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(k => new
            {
                id          = k.ID_Keyword,
                keyword     = k.Keyword,
                group       = k.Phan_Nhom,
                status      = k.Status == 1 ? "Active" : k.Status == 0 ? "Inactive" : "Active",
                currentRank = k.Current_Index,
                lastRank    = k.Last_Index,
                link        = k.Link,
                cost        = k.Chi_Phi,
                seoId       = k.SEO_ID,
                createdAt   = k.Create_Date,
                lastIndexAt = k.Last_Index_Date,
            })
            .ToListAsync();

        return Ok(new { total, page, pageSize, items });
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        var k = await legacy.TSeoKeywords.AsNoTracking()
            .FirstOrDefaultAsync(x => x.ID_Keyword == id);

        if (k == null) return NotFound();

        return Ok(new
        {
            id          = k.ID_Keyword,
            keyword     = k.Keyword,
            group       = k.Phan_Nhom,
            status      = k.Status == 1 ? "Active" : "Inactive",
            currentRank = k.Current_Index,
            lastRank    = k.Last_Index,
            link        = k.Link,
            cost        = k.Chi_Phi,
            seoId       = k.SEO_ID,
            createdAt   = k.Create_Date,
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
    string Keyword,
    string? Group,
    string? Status,
    string? Link,
    decimal? Cost,
    int? SeoId
);
