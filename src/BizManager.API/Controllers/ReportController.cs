using BizManager.Domain.Enums;
using BizManager.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/reports")]
[Authorize]
public class ReportController(AppDbContext db) : ControllerBase
{
    // ── Overview ─────────────────────────────────────────────────────────────

    [HttpGet("overview")]
    public async Task<IActionResult> GetOverview([FromQuery] int year = 0)
    {
        if (year == 0) year = DateTime.UtcNow.Year;
        var yearStart = new DateTime(year, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var yearEnd   = yearStart.AddYears(1);

        var totalCustomers  = await db.Customers.CountAsync();
        var newCustomers    = await db.Customers.CountAsync(c => c.CreatedAt >= yearStart && c.CreatedAt < yearEnd);
        var activeCustomers = await db.Customers.CountAsync(c => c.Status == CustomerStatus.Active);

        var totalContracts  = await db.Contracts.CountAsync();
        var activeContracts = await db.Contracts.CountAsync(c => c.Status == ContractStatus.Active);
        var totalContractValue = await db.Contracts
            .Where(c => c.Status == ContractStatus.Active)
            .SumAsync(c => (decimal?)c.Value) ?? 0;

        var yearContractValue = await db.Contracts
            .Where(c => c.CreatedAt >= yearStart && c.CreatedAt < yearEnd)
            .SumAsync(c => (decimal?)c.Value) ?? 0;

        var totalKeywords  = await db.SeoKeywords.CountAsync();
        var top10Keywords  = await db.SeoKeywords.CountAsync(k => k.CurrentRanking <= 10);
        var totalArticles  = await db.SeoArticles.CountAsync();
        var publishedArticles = await db.SeoArticles.CountAsync(a => a.Status == ArticleStatus.Published);

        return Ok(new
        {
            year,
            customers = new { total = totalCustomers, newThisYear = newCustomers, active = activeCustomers },
            contracts = new
            {
                total = totalContracts,
                active = activeContracts,
                totalValue = totalContractValue,
                yearValue = yearContractValue,
            },
            seo = new { totalKeywords, top10Keywords, totalArticles, publishedArticles },
        });
    }

    // ── Customers ─────────────────────────────────────────────────────────────

    [HttpGet("customers")]
    public async Task<IActionResult> GetCustomers([FromQuery] int year = 0)
    {
        if (year == 0) year = DateTime.UtcNow.Year;
        var yearStart = new DateTime(year, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var yearEnd   = yearStart.AddYears(1);

        // By status
        var byStatus = await db.Customers
            .GroupBy(c => c.Status)
            .Select(g => new { status = g.Key.ToString(), count = g.Count() })
            .ToListAsync();

        // By source (top 8)
        var bySource = await db.Customers
            .Where(c => c.Source != null)
            .GroupBy(c => c.Source!)
            .Select(g => new { source = g.Key, count = g.Count() })
            .OrderByDescending(x => x.count)
            .Take(8)
            .ToListAsync();

        // By industry (top 8)
        var byIndustry = await db.Customers
            .Where(c => c.Industry != null)
            .GroupBy(c => c.Industry!)
            .Select(g => new { industry = g.Key, count = g.Count() })
            .OrderByDescending(x => x.count)
            .Take(8)
            .ToListAsync();

        // Monthly new customers (12 months of selected year)
        var monthlyNew = await db.Customers
            .Where(c => c.CreatedAt >= yearStart && c.CreatedAt < yearEnd)
            .GroupBy(c => c.CreatedAt.Month)
            .Select(g => new { month = g.Key, count = g.Count() })
            .ToListAsync();

        var monthlyNewFull = Enumerable.Range(1, 12).Select(m => new
        {
            month = $"T{m}",
            count = monthlyNew.FirstOrDefault(x => x.month == m)?.count ?? 0,
        });

        // Activity by type
        var byActivity = await db.CustomerActivities
            .GroupBy(a => a.ActivityType)
            .Select(g => new { type = g.Key, count = g.Count() })
            .OrderByDescending(x => x.count)
            .ToListAsync();

        return Ok(new { byStatus, bySource, byIndustry, monthlyNew = monthlyNewFull, byActivity });
    }

    // ── Contracts ─────────────────────────────────────────────────────────────

    [HttpGet("contracts")]
    public async Task<IActionResult> GetContracts([FromQuery] int year = 0)
    {
        if (year == 0) year = DateTime.UtcNow.Year;
        var yearStart = new DateTime(year, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var yearEnd   = yearStart.AddYears(1);

        // By status
        var byStatus = await db.Contracts
            .GroupBy(c => c.Status)
            .Select(g => new { status = g.Key.ToString(), count = g.Count(), value = g.Sum(c => c.Value) })
            .ToListAsync();

        // Monthly value (12 months of selected year)
        var monthlyRaw = await db.Contracts
            .Where(c => c.CreatedAt >= yearStart && c.CreatedAt < yearEnd)
            .GroupBy(c => c.CreatedAt.Month)
            .Select(g => new { month = g.Key, count = g.Count(), value = g.Sum(c => c.Value) })
            .ToListAsync();

        var monthly = Enumerable.Range(1, 12).Select(m =>
        {
            var found = monthlyRaw.FirstOrDefault(x => x.month == m);
            return new { month = $"T{m}", count = found?.count ?? 0, value = found?.value ?? 0 };
        });

        // Top 10 customers by contract value
        var topCustomers = await db.Contracts
            .Include(c => c.Customer)
            .GroupBy(c => new { c.CustomerId, c.Customer.Name })
            .Select(g => new
            {
                customerId = g.Key.CustomerId,
                customerName = g.Key.Name,
                contractCount = g.Count(),
                totalValue = g.Sum(c => c.Value),
            })
            .OrderByDescending(x => x.totalValue)
            .Take(10)
            .ToListAsync();

        // By contract type
        var byType = await db.Contracts
            .Include(c => c.ContractType)
            .GroupBy(c => c.ContractType.Name)
            .Select(g => new { type = g.Key, count = g.Count(), value = g.Sum(c => c.Value) })
            .ToListAsync();

        return Ok(new { byStatus, monthly, topCustomers, byType });
    }

    // ── SEO ───────────────────────────────────────────────────────────────────

    [HttpGet("seo")]
    public async Task<IActionResult> GetSeo([FromQuery] int year = 0)
    {
        if (year == 0) year = DateTime.UtcNow.Year;
        var yearStart = new DateTime(year, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var yearEnd   = yearStart.AddYears(1);

        // Keyword ranking tiers (current)
        var keywordTiers = new[]
        {
            new { tier = "Top 3",   count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking <= 3) },
            new { tier = "4–10",    count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 4  && k.CurrentRanking <= 10) },
            new { tier = "11–20",   count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 11 && k.CurrentRanking <= 20) },
            new { tier = "21–50",   count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 21 && k.CurrentRanking <= 50) },
            new { tier = "51–100",  count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking >= 51 && k.CurrentRanking <= 100) },
            new { tier = "Không xếp hạng", count = await db.SeoKeywords.CountAsync(k => k.CurrentRanking == null || k.CurrentRanking > 100) },
        };

        // Keyword by status
        var keywordByStatus = await db.SeoKeywords
            .GroupBy(k => k.Status)
            .Select(g => new { status = g.Key.ToString(), count = g.Count() })
            .ToListAsync();

        // Articles by status
        var articleByStatus = await db.SeoArticles
            .GroupBy(a => a.Status)
            .Select(g => new { status = g.Key.ToString(), count = g.Count() })
            .ToListAsync();

        // Monthly new articles (12 months selected year)
        var monthlyArticlesRaw = await db.SeoArticles
            .Where(a => a.CreatedAt >= yearStart && a.CreatedAt < yearEnd)
            .GroupBy(a => a.CreatedAt.Month)
            .Select(g => new { month = g.Key, total = g.Count(), ai = g.Count(a => a.AiGenerated) })
            .ToListAsync();

        var monthlyArticles = Enumerable.Range(1, 12).Select(m =>
        {
            var found = monthlyArticlesRaw.FirstOrDefault(x => x.month == m);
            return new { month = $"T{m}", total = found?.total ?? 0, ai = found?.ai ?? 0 };
        });

        // Ranking trend: last 12 months top3/top10/top20 counts
        var trendStart = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(-11);
        var rankingTrend = await db.SeoKeywordRankings
            .Where(r => r.CheckedAt >= trendStart)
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

        var rankingTrendFormatted = rankingTrend.Select(x => new
        {
            month = $"T{x.month}/{x.year % 100:D2}",
            x.top3, x.top10, x.top20,
        });

        // Top keywords by search volume
        var topKeywords = await db.SeoKeywords
            .Where(k => k.SearchVolume != null)
            .OrderByDescending(k => k.SearchVolume)
            .Take(10)
            .Select(k => new { k.Keyword, volume = k.SearchVolume, ranking = k.CurrentRanking, status = k.Status.ToString() })
            .ToListAsync();

        return Ok(new
        {
            keywordTiers, keywordByStatus, articleByStatus,
            monthlyArticles, rankingTrend = rankingTrendFormatted, topKeywords,
        });
    }
}
