using BizManager.API.Authorization;
using BizManager.Domain.Enums;
using BizManager.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
[RequirePermission("dashboard.view")]
public class DashboardController(AppDbContext db) : ControllerBase
{
    [HttpGet("stats")]
    public async Task<IActionResult> GetStats()
    {
        var now = DateTime.UtcNow;
        var thisMonthStart = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var lastMonthStart = thisMonthStart.AddMonths(-1);

        var totalKw      = await db.SeoKeywords.CountAsync();
        var top3         = await db.SeoKeywords.CountAsync(k => k.CurrentRanking <= 3);
        var top4to10     = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 4  && k.CurrentRanking <= 10);
        var top11to20    = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 11 && k.CurrentRanking <= 20);
        var top21to50    = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 21 && k.CurrentRanking <= 50);
        var top51to100   = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 51 && k.CurrentRanking <= 100);
        var totalArt     = await db.SeoArticles.CountAsync();
        var pendingArt   = await db.SeoArticles.CountAsync(a => a.Status == ArticleStatus.Draft || a.Status == ArticleStatus.Review);
        var thisMonthArt = await db.SeoArticles.CountAsync(a => a.CreatedAt >= thisMonthStart);
        var lastMonthArt = await db.SeoArticles.CountAsync(a => a.CreatedAt >= lastMonthStart && a.CreatedAt < thisMonthStart);

        return Ok(new
        {
            keywords = new { total = totalKw, top3, top4to10, top11to20, top21to50, top51to100 },
            articles = new { total = totalArt, pending = pendingArt, thisMonth = thisMonthArt, lastMonth = lastMonthArt },
        });
    }

    [HttpGet("top-keywords")]
    public async Task<IActionResult> GetTopKeywords()
    {
        var keywords = await db.SeoKeywords
            .Where(k => k.CurrentRanking != null && k.CurrentRanking <= 100)
            .OrderBy(k => k.CurrentRanking)
            .Take(10)
            .Select(k => new { id = k.Id, keyword = k.Keyword, position = k.CurrentRanking, volume = k.SearchVolume ?? 0 })
            .ToListAsync();

        return Ok(keywords);
    }

    [HttpGet("keyword-trend")]
    public async Task<IActionResult> GetKeywordTrend()
    {
        var startDate = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(-11);

        var trend = await db.SeoKeywordRankings
            .Where(r => r.CheckedAt >= startDate)
            .GroupBy(r => new { r.CheckedAt.Year, r.CheckedAt.Month })
            .Select(g => new
            {
                year  = g.Key.Year,
                month = g.Key.Month,
                top3  = g.Count(r => r.Position <= 3),
                top10 = g.Count(r => r.Position <= 10),
                top20 = g.Count(r => r.Position <= 20),
            })
            .OrderBy(x => x.year).ThenBy(x => x.month)
            .ToListAsync();

        return Ok(trend.Select(x => new
        {
            month = $"T{x.month}/{x.year % 100:D2}",
            x.top3, x.top10, x.top20,
        }));
    }

    [HttpGet("recent-articles")]
    public async Task<IActionResult> GetRecentArticles()
    {
        var articles = await db.SeoArticles
            .OrderByDescending(a => a.CreatedAt)
            .Take(15)
            .Select(a => new
            {
                id        = a.Id,
                title     = a.Title,
                status    = a.Status.ToString(),
                wordCount = a.WordCount,
                createdAt = a.CreatedAt,
            })
            .ToListAsync();

        return Ok(articles);
    }

    [HttpGet("recent-leads")]
    public async Task<IActionResult> GetRecentLeads()
    {
        var now = DateTime.UtcNow;
        var monthStart = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);

        var leads = await db.Customers
            .Where(c => c.CreatedAt >= monthStart)
            .OrderByDescending(c => c.CreatedAt)
            .Take(20)
            .Select(c => new
            {
                id        = c.Id,
                name      = c.Name,
                phone     = c.Phone,
                source    = c.Source,
                industry  = c.Industry,
                status    = c.Status.ToString(),
                createdAt = c.CreatedAt,
            })
            .ToListAsync();

        return Ok(leads);
    }
}
