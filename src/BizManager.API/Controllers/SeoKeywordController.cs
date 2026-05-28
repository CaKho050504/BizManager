using BizManager.Domain.Entities;
using BizManager.Domain.Enums;
using BizManager.Infrastructure.Data;
using BizManager.API.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/seo/keywords")]
[Authorize]
[RequirePermission("seo.keyword.view")]
public class SeoKeywordController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] Guid? categoryId,
        [FromQuery] int? minVolume,
        [FromQuery] int? maxVolume,
        [FromQuery] int? minDifficulty,
        [FromQuery] int? maxDifficulty,
        [FromQuery] int? minRanking,
        [FromQuery] int? maxRanking,
        [FromQuery] string? sortBy,
        [FromQuery] string? sortDir,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var q = db.SeoKeywords.Include(k => k.Category).AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
            q = q.Where(k => k.Keyword.Contains(search));

        if (Enum.TryParse<KeywordStatus>(status, out var statusEnum))
            q = q.Where(k => k.Status == statusEnum);

        if (categoryId.HasValue)
            q = q.Where(k => k.CategoryId == categoryId);

        if (minVolume.HasValue)
            q = q.Where(k => k.SearchVolume >= minVolume);
        if (maxVolume.HasValue)
            q = q.Where(k => k.SearchVolume <= maxVolume);

        if (minDifficulty.HasValue)
            q = q.Where(k => k.Difficulty >= minDifficulty);
        if (maxDifficulty.HasValue)
            q = q.Where(k => k.Difficulty <= maxDifficulty);

        if (minRanking.HasValue)
            q = q.Where(k => k.CurrentRanking >= minRanking);
        if (maxRanking.HasValue)
            q = q.Where(k => k.CurrentRanking <= maxRanking);

        var descending = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        q = sortBy?.ToLowerInvariant() switch
        {
            "keyword" => descending ? q.OrderByDescending(k => k.Keyword) : q.OrderBy(k => k.Keyword),
            "createdat" or "created" or null or "" => descending ? q.OrderByDescending(k => k.CreatedAt) : q.OrderBy(k => k.CreatedAt),
            _ => q.OrderByDescending(k => k.CreatedAt),
        };

        var total = await q.CountAsync();
        var items = await q
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(k => new
            {
                k.Id, k.Keyword, k.SearchVolume, k.Difficulty,
                k.CurrentRanking, k.TargetUrl, k.Language, k.Priority,
                status = k.Status.ToString(),
                k.Tags, k.Note, k.CreatedAt,
                category = k.Category == null ? null : new { k.Category.Id, k.Category.Name },
            })
            .ToListAsync();

        return Ok(new { total, page, pageSize, items });
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id)
    {
        var k = await db.SeoKeywords
            .Include(k => k.Category)
            .Include(k => k.Rankings.OrderByDescending(r => r.CheckedAt).Take(12))
            .Where(k => k.Id == id)
            .Select(k => new
            {
                k.Id, k.Keyword, k.SearchVolume, k.Difficulty,
                k.CurrentRanking, k.TargetUrl, k.Language, k.Priority,
                status = k.Status.ToString(),
                k.Tags, k.Note, k.CreatedAt, k.ModifiedAt,
                category = k.Category == null ? null : new { k.Category.Id, k.Category.Name },
                rankings = k.Rankings
                    .OrderByDescending(r => r.CheckedAt)
                    .Take(12)
                    .Select(r => new { r.Position, r.CheckedAt, r.SearchEngine }),
            })
            .FirstOrDefaultAsync();

        if (k == null) return NotFound();
        return Ok(k);
    }

    [HttpPost]
    [RequirePermission("seo.keyword.create")]
    public async Task<IActionResult> Create([FromBody] KeywordUpsertDto dto)
    {
        var username = User.Identity?.Name ?? "system";
        var keyword = new SeoKeyword
        {
            Keyword      = dto.Keyword.Trim(),
            SearchVolume = dto.SearchVolume,
            Difficulty   = dto.Difficulty,
            CurrentRanking = dto.CurrentRanking,
            TargetUrl    = dto.TargetUrl,
            Language     = dto.Language ?? "vi",
            Priority     = dto.Priority,
            Status       = Enum.TryParse<KeywordStatus>(dto.Status, out var s) ? s : KeywordStatus.Active,
            Tags         = dto.Tags,
            Note         = dto.Note,
            CategoryId   = dto.CategoryId,
            CreatedBy    = username,
        };

        db.SeoKeywords.Add(keyword);
        await db.SaveChangesAsync();
        return Ok(new { keyword.Id });
    }

    [HttpPut("{id:guid}")]
    [RequirePermission("seo.keyword.edit")]
    public async Task<IActionResult> Update(Guid id, [FromBody] KeywordUpsertDto dto)
    {
        var keyword = await db.SeoKeywords.FindAsync(id);
        if (keyword == null) return NotFound();

        keyword.Keyword        = dto.Keyword.Trim();
        keyword.SearchVolume   = dto.SearchVolume;
        keyword.Difficulty     = dto.Difficulty;
        keyword.CurrentRanking = dto.CurrentRanking;
        keyword.TargetUrl      = dto.TargetUrl;
        keyword.Language       = dto.Language ?? "vi";
        keyword.Priority       = dto.Priority;
        keyword.Status         = Enum.TryParse<KeywordStatus>(dto.Status, out var s) ? s : keyword.Status;
        keyword.Tags           = dto.Tags;
        keyword.Note           = dto.Note;
        keyword.CategoryId     = dto.CategoryId;
        keyword.ModifiedAt     = DateTime.UtcNow;
        keyword.ModifiedBy     = User.Identity?.Name ?? "system";

        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:guid}")]
    [RequirePermission("seo.keyword.delete")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var keyword = await db.SeoKeywords.FindAsync(id);
        if (keyword == null) return NotFound();

        db.SeoKeywords.Remove(keyword);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("categories")]
    public async Task<IActionResult> GetCategories()
    {
        var cats = await db.SeoCategories
            .OrderBy(c => c.Name)
            .Select(c => new { c.Id, c.Name, c.Slug })
            .ToListAsync();
        return Ok(cats);
    }

    [HttpPost("categories")]
    [RequirePermission("seo.keyword.create")]
    public async Task<IActionResult> CreateCategory([FromBody] CategoryCreateDto dto)
    {
        var name = dto.Name.Trim();
        var slug = string.IsNullOrWhiteSpace(dto.Slug)
            ? name.ToLowerInvariant().Replace(" ", "-")
            : dto.Slug.Trim().ToLowerInvariant();

        var existing = await db.SeoCategories.FirstOrDefaultAsync(c => c.Slug == slug);
        if (existing != null)
            return Ok(new { existing.Id, existing.Name, existing.Slug });

        var category = new SeoCategory
        {
            Name = name,
            Slug = slug,
            CreatedBy = User.Identity?.Name ?? "system",
        };

        db.SeoCategories.Add(category);
        await db.SaveChangesAsync();
        return Ok(new { category.Id, category.Name, category.Slug });
    }
}

public record KeywordUpsertDto(
    string Keyword,
    int? SearchVolume,
    int? Difficulty,
    int? CurrentRanking,
    string? TargetUrl,
    string? Language,
    int Priority,
    string? Status,
    string? Tags,
    string? Note,
    Guid? CategoryId
);

public record CategoryCreateDto(string Name, string? Slug);
