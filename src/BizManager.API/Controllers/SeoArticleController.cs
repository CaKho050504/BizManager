using BizManager.Application.Common.Interfaces;
using BizManager.API.Authorization;
using BizManager.Infrastructure.Data.Legacy;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Text;
using System.Text.RegularExpressions;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/seo/articles")]
[Authorize]
[RequirePermission("seo.article.view")]
public class SeoArticleController(LegacyDbContext legacy, IAiService aiService) : ControllerBase
{
    private static string StatusToString(int? status) => status switch
    {
        1 => "Published",
        2 => "Review",
        _ => "Draft",
    };

    private static int StatusFromString(string? status) => status?.ToLowerInvariant() switch
    {
        "published" => 1,
        "review"    => 2,
        _           => 0,
    };

    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] int? keywordId,
        [FromQuery] string? sortBy,
        [FromQuery] string? sortDir,
        [FromQuery] DateTime? createdFrom,
        [FromQuery] DateTime? createdTo,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var q = legacy.TSeoBaiViets.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
            q = q.Where(a =>
                (a.Title != null && a.Title.Contains(search)) ||
                (a.Content != null && a.Content.Contains(search)) ||
                (a.MetaDescription != null && a.MetaDescription.Contains(search)));

        if (!string.IsNullOrWhiteSpace(status))
        {
            var statusInt = StatusFromString(status);
            q = q.Where(a => a.Status == statusInt);
        }

        if (keywordId.HasValue)
            q = q.Where(a => a.ID_Keyword == keywordId.Value);

        if (createdFrom.HasValue)
            q = q.Where(a => a.Create_Date >= createdFrom.Value.Date);

        if (createdTo.HasValue)
            q = q.Where(a => a.Create_Date < createdTo.Value.Date.AddDays(1));

        var descending = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        q = sortBy?.ToLowerInvariant() switch
        {
            "title" => descending ? q.OrderByDescending(a => a.Title) : q.OrderBy(a => a.Title),
            _ => descending ? q.OrderByDescending(a => a.Create_Date) : q.OrderBy(a => a.Create_Date),
        };

        var total = await q.CountAsync();
        var items = await q
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(a => new
            {
                id              = a.ID_BaiViet,
                title           = a.Title,
                status          = a.Status == 1 ? "Published" : a.Status == 2 ? "Review" : "Draft",
                createdAt       = a.Create_Date,
                publishedAt     = a.Finish_Date,
                url             = a.Link_Detail,
                metaTitle       = a.MetaTitle,
                metaDescription = a.MetaDescription,
                keywordId       = a.ID_Keyword,
                staffId         = a.StaffID,
            })
            .ToListAsync();

        return Ok(new { total, page, pageSize, items });
    }

    [HttpGet("{id:long}")]
    public async Task<IActionResult> GetById(long id)
    {
        var a = await legacy.TSeoBaiViets.AsNoTracking()
            .FirstOrDefaultAsync(x => x.ID_BaiViet == id);

        if (a == null) return NotFound();

        return Ok(new
        {
            id              = a.ID_BaiViet,
            title           = a.Title,
            content         = a.Content,
            status          = StatusToString(a.Status),
            createdAt       = a.Create_Date,
            publishedAt     = a.Finish_Date,
            url             = a.Link_Detail,
            metaTitle       = a.MetaTitle,
            metaDescription = a.MetaDescription,
            keywordId       = a.ID_Keyword,
            staffId         = a.StaffID,
            str1            = a.Str1,
        });
    }

    [HttpPost]
    [RequirePermission("seo.article.create")]
    public async Task<IActionResult> Create([FromBody] LegacyArticleUpsertDto dto)
    {
        var statusInt = StatusFromString(dto.Status);

        var article = new TSeoBaiViet
        {
            ID_Keyword      = dto.KeywordId,
            Title           = dto.Title?.Trim(),
            Content         = dto.Content?.Trim(),
            Status          = statusInt,
            StaffID         = dto.StaffId,
            Create_Date     = DateTime.Now,
            Finish_Date     = statusInt == 1 ? (dto.PublishedAt ?? DateTime.Now) : dto.PublishedAt,
            Link_Detail     = dto.Url,
            MetaTitle       = dto.MetaTitle,
            MetaDescription = dto.MetaDescription,
            Str1            = dto.Str1,
        };

        legacy.TSeoBaiViets.Add(article);
        await legacy.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById), new { id = article.ID_BaiViet }, new { id = article.ID_BaiViet });
    }

    [HttpPut("{id:long}")]
    [RequirePermission("seo.article.edit")]
    public async Task<IActionResult> Update(long id, [FromBody] LegacyArticleUpsertDto dto)
    {
        var article = await legacy.TSeoBaiViets.FindAsync(id);
        if (article == null) return NotFound();

        var statusInt = StatusFromString(dto.Status);

        article.ID_Keyword      = dto.KeywordId;
        article.Title           = dto.Title?.Trim();
        article.Content         = dto.Content?.Trim();
        article.Status          = statusInt;
        article.StaffID         = dto.StaffId;
        article.Finish_Date     = statusInt == 1 ? (dto.PublishedAt ?? article.Finish_Date ?? DateTime.Now) : dto.PublishedAt;
        article.Link_Detail     = dto.Url;
        article.MetaTitle       = dto.MetaTitle;
        article.MetaDescription = dto.MetaDescription;
        article.Str1            = dto.Str1;

        await legacy.SaveChangesAsync();
        return NoContent();
    }

    [HttpPut("{id:long}/status")]
    [RequirePermission("seo.article.edit")]
    public async Task<IActionResult> UpdateStatus(long id, [FromBody] LegacyArticleStatusDto dto)
    {
        var article = await legacy.TSeoBaiViets.FindAsync(id);
        if (article == null) return NotFound();

        var statusInt = StatusFromString(dto.Status);
        article.Status = statusInt;
        if (statusInt == 1 && article.Finish_Date == null)
            article.Finish_Date = DateTime.Now;

        await legacy.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:long}")]
    [RequirePermission("seo.article.delete")]
    public async Task<IActionResult> Delete(long id)
    {
        var article = await legacy.TSeoBaiViets.FindAsync(id);
        if (article == null) return NotFound();

        legacy.TSeoBaiViets.Remove(article);
        await legacy.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("generate")]
    [RequirePermission("seo.article.generate")]
    public async Task<IActionResult> Generate([FromBody] LegacyGenerateArticleDto dto, CancellationToken ct)
    {
        // Look up the keyword text from TSEO_Keyword
        string keywordText = dto.KeywordText ?? string.Empty;
        if (dto.KeywordId.HasValue && string.IsNullOrWhiteSpace(keywordText))
        {
            var kw = await legacy.TSeoKeywords.AsNoTracking()
                .FirstOrDefaultAsync(k => k.ID_Keyword == dto.KeywordId.Value, ct);
            keywordText = kw?.Keyword ?? string.Empty;
        }

        if (string.IsNullOrWhiteSpace(keywordText))
            return BadRequest(new { message = "Không tìm thấy từ khóa" });

        var content = await aiService.GenerateArticleAsync(keywordText, dto.Instructions, ct);
        var title   = string.IsNullOrWhiteSpace(dto.Title) ? keywordText : dto.Title.Trim();
        var metaDescription = await aiService.GenerateMetaDescriptionAsync(title, content, ct);

        var article = new TSeoBaiViet
        {
            ID_Keyword      = dto.KeywordId,
            Title           = title,
            Content         = content,
            MetaDescription = metaDescription,
            MetaTitle       = title,
            Status          = 0, // Draft
            Create_Date     = DateTime.Now,
            Str1            = "ai-generated",
        };

        legacy.TSeoBaiViets.Add(article);
        await legacy.SaveChangesAsync(ct);

        return CreatedAtAction(nameof(GetById), new { id = article.ID_BaiViet }, new { id = article.ID_BaiViet });
    }

    [HttpPost("upload")]
    [RequirePermission("seo.article.create")]
    [RequestSizeLimit(50_000_000)]
    public async Task<IActionResult> UploadMedia(IFormFile file, CancellationToken ct)
    {
        if (file.Length == 0)
            return BadRequest(new { message = "File rỗng" });

        var allowed = new[] { ".jpg", ".jpeg", ".png", ".webp", ".gif", ".mp4", ".webm", ".mov" };
        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!allowed.Contains(extension))
            return BadRequest(new { message = "Chỉ hỗ trợ ảnh hoặc video jpg, png, webp, gif, mp4, webm, mov" });

        var folder = Path.Combine(Directory.GetCurrentDirectory(), "wwwroot", "uploads", "seo");
        Directory.CreateDirectory(folder);

        var fileName = $"{Guid.NewGuid():N}{extension}";
        var path = Path.Combine(folder, fileName);

        await using var stream = System.IO.File.Create(path);
        await file.CopyToAsync(stream, ct);

        var url = $"/uploads/seo/{fileName}";
        return Ok(new { url, fileName = file.FileName, file.ContentType, file.Length });
    }
}

// ── DTOs ────────────────────────────────────────────────────────────────────────

public record LegacyArticleUpsertDto(
    string? Title,
    string? Content,
    string? MetaTitle,
    string? MetaDescription,
    string? Url,
    string? Status,
    DateTime? PublishedAt,
    int? KeywordId,
    int? StaffId,
    string? Str1
);

public record LegacyArticleStatusDto(string Status);

public record LegacyGenerateArticleDto(
    int? KeywordId,
    string? KeywordText,
    string? Title,
    string? Instructions
);
