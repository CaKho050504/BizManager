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
        [FromQuery] string?   search,
        [FromQuery] string?   status,
        [FromQuery] int?      keywordId,
        [FromQuery] int?      customerId,   // lọc theo khách hàng
        [FromQuery] string?   sortBy,
        [FromQuery] string?   sortDir,
        [FromQuery] DateTime? createdFrom,
        [FromQuery] DateTime? createdTo,
        [FromQuery] int page     = 1,
        [FromQuery] int pageSize = 20)
    {
        page     = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 100);

        // Nếu lọc theo khách hàng, lấy danh sách keyword IDs của họ trước
        List<int>? allowedKeywordIds = null;
        if (customerId.HasValue)
        {
            var projectIds = await legacy.TProjects.AsNoTracking()
                .Where(p => p.CustomerID == customerId.Value)
                .Select(p => p.ProjectID)
                .ToListAsync();
            allowedKeywordIds = await legacy.TSeoKeywords.AsNoTracking()
                .Where(k => k.SEO_ID.HasValue && projectIds.Contains(k.SEO_ID.Value))
                .Select(k => k.ID_Keyword)
                .ToListAsync();
        }

        var q = legacy.TSeoBaiViets.AsNoTracking().AsQueryable();

        if (allowedKeywordIds != null)
            q = q.Where(a => a.ID_Keyword.HasValue && allowedKeywordIds.Contains(a.ID_Keyword.Value));

        if (!string.IsNullOrWhiteSpace(search))
            q = q.Where(a =>
                (a.Title != null && a.Title.Contains(search)) ||
                (a.MetaTitle != null && a.MetaTitle.Contains(search)) ||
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

        var desc = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        q = sortBy?.ToLowerInvariant() switch
        {
            "title"  => desc ? q.OrderByDescending(a => a.Title)       : q.OrderBy(a => a.Title),
            "status" => desc ? q.OrderByDescending(a => a.Status)      : q.OrderBy(a => a.Status),
            _        => desc ? q.OrderByDescending(a => a.Create_Date) : q.OrderBy(a => a.Create_Date),
        };

        var total    = await q.CountAsync();
        var rawItems = await q
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(a => new
            {
                a.ID_BaiViet, a.Title, a.Status, a.Create_Date,
                a.Finish_Date, a.Link_Detail, a.MetaTitle, a.MetaDescription,
                a.ID_Keyword, a.StaffID,
            })
            .ToListAsync();

        // Ghép keyword + customer để hiển thị
        var kwIds = rawItems.Where(a => a.ID_Keyword.HasValue).Select(a => a.ID_Keyword!.Value).Distinct().ToList();
        var keywords = await legacy.TSeoKeywords.AsNoTracking()
            .Where(k => kwIds.Contains(k.ID_Keyword))
            .Select(k => new { k.ID_Keyword, k.Keyword, k.SEO_ID })
            .ToListAsync();

        var seoIds = keywords.Where(k => k.SEO_ID.HasValue).Select(k => k.SEO_ID!.Value).Distinct().ToList();
        var projects = await legacy.TProjects.AsNoTracking()
            .Where(p => seoIds.Contains(p.ProjectID))
            .Select(p => new { p.ProjectID, p.Name, p.CustomerID })
            .ToListAsync();

        var custIds2 = projects.Where(p => p.CustomerID.HasValue).Select(p => (long)p.CustomerID!.Value).Distinct().ToList();
        var customers = await legacy.TCustomers.AsNoTracking()
            .Where(c => custIds2.Contains(c.CustomerID))
            .Select(c => new { c.CustomerID, c.CustomerName })
            .ToListAsync();

        var kwMap   = keywords.ToDictionary(k => k.ID_Keyword);
        var projMap = projects.ToDictionary(p => p.ProjectID);
        var custMap = customers.ToDictionary(c => c.CustomerID);

        // Lấy thêm content để đếm wordCount và check aiGenerated
        var itemIds = rawItems.Select(x => x.ID_BaiViet).ToList();
        var contents = await legacy.TSeoBaiViets.AsNoTracking()
            .Where(a => itemIds.Contains(a.ID_BaiViet))
            .Select(a => new { a.ID_BaiViet, a.Content, a.Str1 })
            .ToListAsync();
        var contentMap = contents.ToDictionary(c => c.ID_BaiViet);

        static int CountWords(string? text)
        {
            if (string.IsNullOrWhiteSpace(text)) return 0;
            return text.Split(new[] { ' ', '\n', '\r', '\t' }, StringSplitOptions.RemoveEmptyEntries).Length;
        }

        var items = rawItems.Select(a =>
        {
            kwMap.TryGetValue(a.ID_Keyword ?? -1, out var kw);
            projMap.TryGetValue(kw?.SEO_ID ?? -1, out var proj);
            custMap.TryGetValue(proj?.CustomerID.HasValue == true ? (long)proj.CustomerID!.Value : -1, out var cust);
            contentMap.TryGetValue(a.ID_BaiViet, out var cnt);
            return new
            {
                id              = a.ID_BaiViet,
                title           = a.Title,
                statusLabel     = a.Status == 3 ? "Đã đăng" : a.Status == 2 ? "Chờ duyệt" : a.Status == 1 ? "Đang làm" : "Nháp",
                status          = a.Status,
                createdAt       = a.Create_Date,
                publishedAt     = a.Finish_Date,
                url             = a.Link_Detail,
                metaTitle       = a.MetaTitle,
                metaDescription = a.MetaDescription,
                keywordId       = a.ID_Keyword,
                keywordName     = kw?.Keyword,
                projectName     = proj?.Name,
                customerName    = cust?.CustomerName,
                customerId      = proj?.CustomerID,
                staffId         = a.StaffID,
                wordCount       = CountWords(cnt?.Content),
                aiGenerated     = cnt?.Str1 == "ai-generated",
            };
        }).ToList();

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

        var now     = DateTime.Now;
        var article = new TSeoBaiViet
        {
            ID_Keyword      = dto.KeywordId,
            Title           = title,
            MucLuc          = string.Empty,
            Content         = content,
            MetaDescription = metaDescription,
            MetaTitle       = title,
            Status          = 0,
            Create_Date     = now,
            Modify_Date     = now,
            Reg_ID          = 0,
            Modify_ID       = 0,
            Str1            = "ai-generated",
        };

        legacy.TSeoBaiViets.Add(article);
        await legacy.SaveChangesAsync(ct);

        return CreatedAtAction(nameof(GetById), new { id = article.ID_BaiViet }, new { id = article.ID_BaiViet });
    }

    [HttpPost("generate/batch")]
    [RequirePermission("seo.article.generate")]
    public async Task<IActionResult> GenerateBatch([FromBody] LegacyBatchGenerateDto dto, CancellationToken ct)
    {
        if (dto.KeywordIds == null || dto.KeywordIds.Count == 0)
            return BadRequest(new { message = "Vui lòng chọn ít nhất 1 từ khóa." });

        var keywords = await legacy.TSeoKeywords.AsNoTracking()
            .Where(k => dto.KeywordIds.Contains(k.ID_Keyword))
            .ToListAsync(ct);

        if (keywords.Count == 0)
            return BadRequest(new { message = "Không tìm thấy từ khóa nào hợp lệ." });

        var results = new List<object>();
        var errors  = new List<string>();

        foreach (var kw in keywords)
        {
            if (ct.IsCancellationRequested) break;
            try
            {
                var keywordText     = kw.Keyword ?? string.Empty;
                var content         = await aiService.GenerateArticleAsync(keywordText, dto.Instructions, ct);
                var title           = string.IsNullOrWhiteSpace(dto.Title) ? keywordText : dto.Title.Trim();
                var metaDescription = await aiService.GenerateMetaDescriptionAsync(title, content, ct);

                var now2    = DateTime.Now;
                var article = new TSeoBaiViet
                {
                    ID_Keyword      = kw.ID_Keyword,
                    Title           = title,
                    MucLuc          = string.Empty,
                    Content         = content,
                    MetaDescription = metaDescription,
                    MetaTitle       = title,
                    Status          = 0,
                    Create_Date     = now2,
                    Modify_Date     = now2,
                    Reg_ID          = 0,
                    Modify_ID       = 0,
                    Str1            = "ai-generated",
                };
                legacy.TSeoBaiViets.Add(article);
                await legacy.SaveChangesAsync(ct);
                results.Add(new { id = article.ID_BaiViet, keyword = keywordText, title });
            }
            catch (Exception ex)
            {
                errors.Add($"[{kw.Keyword}]: {ex.Message}");
            }
        }

        return Ok(new
        {
            total   = keywords.Count,
            success = results.Count,
            failed  = errors.Count,
            results,
            errors,
            message = $"Đã sinh {results.Count}/{keywords.Count} bài viết.",
        });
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

public class LegacyBatchGenerateDto
{
    public List<int> KeywordIds    { get; set; } = [];
    public string?   Title         { get; set; }
    public string?   Instructions  { get; set; }
}
