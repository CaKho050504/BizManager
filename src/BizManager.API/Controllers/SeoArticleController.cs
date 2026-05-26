using BizManager.Application.Common.Interfaces;
using BizManager.API.Authorization;
using BizManager.Domain.Entities;
using BizManager.Domain.Enums;
using BizManager.Infrastructure.Data;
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
public class SeoArticleController(AppDbContext db, IAiService aiService, IConfiguration config) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] Guid? keywordId,
        [FromQuery] Guid? categoryId,
        [FromQuery] bool? aiGenerated,
        [FromQuery] DateTime? createdFrom,
        [FromQuery] DateTime? createdTo,
        [FromQuery] int? minWords,
        [FromQuery] int? maxWords,
        [FromQuery] string? sortBy,
        [FromQuery] string? sortDir,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var q = db.SeoArticles
            .Include(a => a.Keyword)
            .Include(a => a.Category)
            .AsNoTracking()
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
            q = q.Where(a =>
                a.Title.Contains(search) ||
                a.Content.Contains(search) ||
                (a.MetaDescription != null && a.MetaDescription.Contains(search)) ||
                (a.MetaKeywords != null && a.MetaKeywords.Contains(search)) ||
                (a.Slug != null && a.Slug.Contains(search)));

        if (Enum.TryParse<ArticleStatus>(status, true, out var statusEnum))
            q = q.Where(a => a.Status == statusEnum);

        if (keywordId.HasValue)
            q = q.Where(a => a.KeywordId == keywordId);

        if (categoryId.HasValue)
            q = q.Where(a => a.CategoryId == categoryId);

        if (aiGenerated.HasValue)
            q = q.Where(a => a.AiGenerated == aiGenerated.Value);

        if (createdFrom.HasValue)
            q = q.Where(a => a.CreatedAt >= createdFrom.Value.Date);

        if (createdTo.HasValue)
            q = q.Where(a => a.CreatedAt < createdTo.Value.Date.AddDays(1));

        if (minWords.HasValue)
            q = q.Where(a => a.WordCount >= minWords.Value);

        if (maxWords.HasValue)
            q = q.Where(a => a.WordCount <= maxWords.Value);

        var descending = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        q = sortBy?.ToLowerInvariant() switch
        {
            "title" => descending ? q.OrderByDescending(a => a.Title) : q.OrderBy(a => a.Title),
            "createdat" or "created" or null or "" => descending ? q.OrderByDescending(a => a.CreatedAt) : q.OrderBy(a => a.CreatedAt),
            _ => q.OrderByDescending(a => a.CreatedAt),
        };

        var total = await q.CountAsync();
        var items = await q
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(a => new
            {
                a.Id,
                a.Title,
                a.Slug,
                a.MetaDescription,
                a.WordCount,
                a.ReadTimeMinutes,
                a.AiGenerated,
                a.AiModel,
                a.PublishedAt,
                a.CreatedAt,
                status = a.Status.ToString(),
                keyword = new { a.Keyword.Id, a.Keyword.Keyword },
                category = a.Category == null ? null : new { a.Category.Id, a.Category.Name },
            })
            .ToListAsync();

        return Ok(new { total, page, pageSize, items });
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id)
    {
        var article = await db.SeoArticles
            .Include(a => a.Keyword)
            .Include(a => a.Category)
            .AsNoTracking()
            .Where(a => a.Id == id)
            .Select(a => new
            {
                a.Id,
                a.Title,
                a.Content,
                a.MetaDescription,
                a.MetaKeywords,
                a.Slug,
                a.FeaturedImageUrl,
                a.WordCount,
                a.ReadTimeMinutes,
                status = a.Status.ToString(),
                a.PublishedAt,
                a.AiGenerated,
                a.AiModel,
                a.AiPrompt,
                a.ViewCount,
                a.ReviewNote,
                a.KeywordId,
                a.CategoryId,
                a.CreatedAt,
                a.CreatedBy,
                a.ModifiedAt,
                a.ModifiedBy,
                keyword = new { a.Keyword.Id, a.Keyword.Keyword },
                category = a.Category == null ? null : new { a.Category.Id, a.Category.Name },
            })
            .FirstOrDefaultAsync();

        return article == null ? NotFound() : Ok(article);
    }

    [HttpPost]
    [RequirePermission("seo.article.create")]
    public async Task<IActionResult> Create([FromBody] ArticleUpsertDto dto)
    {
        var keyword = await db.SeoKeywords.FindAsync(dto.KeywordId);
        if (keyword == null)
            return BadRequest(new { message = "Từ khóa không tồn tại" });

        var status = ParseStatus(dto.Status, ArticleStatus.Draft);
        var article = new SeoArticle
        {
            Title = dto.Title.Trim(),
            Content = dto.Content.Trim(),
            MetaDescription = dto.MetaDescription,
            MetaKeywords = dto.MetaKeywords,
            Slug = string.IsNullOrWhiteSpace(dto.Slug) ? Slugify(dto.Title) : Slugify(dto.Slug),
            FeaturedImageUrl = dto.FeaturedImageUrl,
            Status = status,
            PublishedAt = status == ArticleStatus.Published ? dto.PublishedAt ?? DateTime.UtcNow : dto.PublishedAt,
            ReviewNote = dto.ReviewNote,
            KeywordId = dto.KeywordId,
            CategoryId = dto.CategoryId,
            CreatedBy = CurrentUser(),
        };

        ApplyContentMetrics(article);
        db.SeoArticles.Add(article);
        await db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById), new { id = article.Id }, new { article.Id });
    }

    [HttpPut("{id:guid}")]
    [RequirePermission("seo.article.edit")]
    public async Task<IActionResult> Update(Guid id, [FromBody] ArticleUpsertDto dto)
    {
        var article = await db.SeoArticles.FindAsync(id);
        if (article == null)
            return NotFound();

        if (!await db.SeoKeywords.AnyAsync(k => k.Id == dto.KeywordId))
            return BadRequest(new { message = "Từ khóa không tồn tại" });

        var status = ParseStatus(dto.Status, article.Status);
        article.Title = dto.Title.Trim();
        article.Content = dto.Content.Trim();
        article.MetaDescription = dto.MetaDescription;
        article.MetaKeywords = dto.MetaKeywords;
        article.Slug = string.IsNullOrWhiteSpace(dto.Slug) ? Slugify(dto.Title) : Slugify(dto.Slug);
        article.FeaturedImageUrl = dto.FeaturedImageUrl;
        article.Status = status;
        article.PublishedAt = status == ArticleStatus.Published
            ? dto.PublishedAt ?? article.PublishedAt ?? DateTime.UtcNow
            : dto.PublishedAt;
        article.ReviewNote = dto.ReviewNote;
        article.KeywordId = dto.KeywordId;
        article.CategoryId = dto.CategoryId;
        article.ModifiedAt = DateTime.UtcNow;
        article.ModifiedBy = CurrentUser();

        ApplyContentMetrics(article);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPut("{id:guid}/status")]
    [RequirePermission("seo.article.edit")]
    public async Task<IActionResult> UpdateStatus(Guid id, [FromBody] ArticleStatusDto dto)
    {
        var article = await db.SeoArticles.FindAsync(id);
        if (article == null)
            return NotFound();

        article.Status = ParseStatus(dto.Status, article.Status);
        article.PublishedAt = article.Status == ArticleStatus.Published
            ? article.PublishedAt ?? DateTime.UtcNow
            : article.PublishedAt;
        article.ModifiedAt = DateTime.UtcNow;
        article.ModifiedBy = CurrentUser();
        await db.SaveChangesAsync();

        return NoContent();
    }

    [HttpDelete("{id:guid}")]
    [RequirePermission("seo.article.delete")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var article = await db.SeoArticles.FindAsync(id);
        if (article == null)
            return NotFound();

        db.SeoArticles.Remove(article);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("generate")]
    [RequirePermission("seo.article.generate")]
    public async Task<IActionResult> Generate([FromBody] GenerateArticleDto dto, CancellationToken ct)
    {
        var keyword = await db.SeoKeywords
            .Include(k => k.Category)
            .FirstOrDefaultAsync(k => k.Id == dto.KeywordId, ct);

        if (keyword == null)
            return BadRequest(new { message = "Từ khóa không tồn tại" });

        var content = await aiService.GenerateArticleAsync(keyword.Keyword, dto.Instructions, ct);
        var title = string.IsNullOrWhiteSpace(dto.Title) ? keyword.Keyword : dto.Title.Trim();
        var metaDescription = await aiService.GenerateMetaDescriptionAsync(title, content, ct);

        var article = new SeoArticle
        {
            Title = title,
            Content = content,
            MetaDescription = metaDescription,
            MetaKeywords = keyword.Keyword,
            Slug = Slugify(title),
            Status = ArticleStatus.Draft,
            AiGenerated = true,
            AiModel = config["OpenRouter:Model"] ?? "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
            AiPrompt = dto.Instructions,
            KeywordId = keyword.Id,
            CategoryId = dto.CategoryId ?? keyword.CategoryId,
            CreatedBy = CurrentUser(),
        };

        ApplyContentMetrics(article);
        db.SeoArticles.Add(article);
        await db.SaveChangesAsync(ct);

        return CreatedAtAction(nameof(GetById), new { id = article.Id }, new { article.Id });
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

    private string CurrentUser() => User.Identity?.Name ?? "system";

    private static ArticleStatus ParseStatus(string? status, ArticleStatus fallback) =>
        Enum.TryParse<ArticleStatus>(status, true, out var parsed) ? parsed : fallback;

    private static void ApplyContentMetrics(SeoArticle article)
    {
        article.WordCount = CountWords(article.Content);
        article.ReadTimeMinutes = Math.Max(1, (int)Math.Ceiling(article.WordCount / 220d));
    }

    private static int CountWords(string text) =>
        Regex.Matches(text, @"[\p{L}\p{N}]+").Count;

    private static string Slugify(string value)
    {
        var normalized = value.Trim().ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder();
        foreach (var ch in normalized)
        {
            var category = System.Globalization.CharUnicodeInfo.GetUnicodeCategory(ch);
            if (category == System.Globalization.UnicodeCategory.NonSpacingMark)
                continue;

            if (char.IsLetterOrDigit(ch))
                sb.Append(ch);
            else if (char.IsWhiteSpace(ch) || ch == '-' || ch == '_')
                sb.Append('-');
        }

        return Regex.Replace(sb.ToString(), "-{2,}", "-").Trim('-');
    }
}

public record ArticleUpsertDto(
    string Title,
    string Content,
    string? MetaDescription,
    string? MetaKeywords,
    string? Slug,
    string? FeaturedImageUrl,
    string? Status,
    DateTime? PublishedAt,
    string? ReviewNote,
    Guid KeywordId,
    Guid? CategoryId
);

public record ArticleStatusDto(string Status);

public record GenerateArticleDto(
    Guid KeywordId,
    Guid? CategoryId,
    string? Title,
    string? Instructions
);
