using BizManager.API.Authorization;
using BizManager.Infrastructure.Data.Legacy;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
[RequirePermission("dashboard.view")]
public class DashboardController(LegacyDbContext legacy) : ControllerBase
{
    [HttpGet("stats")]
    public async Task<IActionResult> GetStats()
    {
        var now            = DateTime.UtcNow;
        var thisMonthStart = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var lastMonthStart = thisMonthStart.AddMonths(-1);

        // Keywords from TSEO_Keyword
        var totalKw    = await legacy.TSeoKeywords.CountAsync();
        var ranked     = await legacy.TSeoKeywords.CountAsync(k => k.Current_Index != null && k.Current_Index > 0);
        var top3       = await legacy.TSeoKeywords.CountAsync(k => k.Current_Index != null && k.Current_Index > 0 && k.Current_Index <= 3);
        var top4to10   = await legacy.TSeoKeywords.CountAsync(k => k.Current_Index >= 4  && k.Current_Index <= 10);
        var top11to20  = await legacy.TSeoKeywords.CountAsync(k => k.Current_Index >= 11 && k.Current_Index <= 20);
        var top21to50  = await legacy.TSeoKeywords.CountAsync(k => k.Current_Index >= 21 && k.Current_Index <= 50);
        var top51to100 = await legacy.TSeoKeywords.CountAsync(k => k.Current_Index >= 51 && k.Current_Index <= 100);
        var unranked   = totalKw - ranked;

        // Articles from TSEO_BaiViet
        var totalArt     = await legacy.TSeoBaiViets.CountAsync();
        var pendingArt   = await legacy.TSeoBaiViets.CountAsync(a => a.Status == 0 || a.Status == 2);
        var thisMonthArt = await legacy.TSeoBaiViets.CountAsync(a => a.Create_Date >= thisMonthStart);
        var lastMonthArt = await legacy.TSeoBaiViets.CountAsync(a => a.Create_Date >= lastMonthStart && a.Create_Date < thisMonthStart);

        // Customer stats from legacy TCustomer
        var totalCustomers      = await legacy.TCustomers.CountAsync();
        var activeCustomers     = await legacy.TCustomers.CountAsync(c => c.Status == 1);
        var thisMonthCustomers  = await legacy.TCustomers.CountAsync(c => c.RegDate >= thisMonthStart);

        // Contract stats from legacy TContract
        var totalContracts      = await legacy.TContracts.CountAsync();
        var activeContracts     = await legacy.TContracts.CountAsync(c => c.Status == 1);

        // Project stats from legacy TProject
        var totalProjects       = await legacy.TProjects.CountAsync();
        var activeProjects      = await legacy.TProjects.CountAsync(p => p.Status == 1);

        return Ok(new
        {
            keywords  = new { total = totalKw, ranked, unranked, top3, top4to10, top11to20, top21to50, top51to100 },
            articles  = new { total = totalArt, pending = pendingArt, thisMonth = thisMonthArt, lastMonth = lastMonthArt },
            customers = new { total = totalCustomers, active = activeCustomers, thisMonth = thisMonthCustomers },
            contracts = new { total = totalContracts, active = activeContracts },
            projects  = new { total = totalProjects, active = activeProjects },
        });
    }

    [HttpGet("top-keywords")]
    public async Task<IActionResult> GetTopKeywords()
    {
        var keywords = await legacy.TSeoKeywords
            .OrderBy(k => k.Current_Index == null || k.Current_Index <= 0 ? 1 : 0)
            .ThenBy(k => k.Current_Index)
            .ThenBy(k => k.ID_Keyword)
            .Take(15)
            .Select(k => new
            {
                id       = k.ID_Keyword,
                keyword  = k.Keyword,
                position = k.Current_Index,
                domain   = k.Link,
                group    = k.Phan_Nhom,
                status   = k.Status,
            })
            .ToListAsync();

        return Ok(keywords);
    }

    [HttpGet("keyword-groups")]
    public async Task<IActionResult> GetKeywordGroups()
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

    [HttpGet("keyword-trend")]
    public async Task<IActionResult> GetKeywordTrend()
    {
        var keywords = await legacy.TSeoKeywords
            .Where(k => k.Last_Index_Date != null)
            .Select(k => new { k.Last_Index_Date, k.Current_Index, k.Last_Index })
            .ToListAsync();

        var months = Enumerable.Range(0, 12)
            .Select(i => DateTime.UtcNow.AddMonths(-i))
            .Select(d => new { d.Year, d.Month })
            .Reverse()
            .ToList();

        var result = months.Select(m =>
        {
            var inMonth = keywords.Where(k => k.Last_Index_Date?.Year == m.Year && k.Last_Index_Date?.Month == m.Month).ToList();
            return new
            {
                month = $"T{m.Month}/{m.Year % 100:D2}",
                top3  = inMonth.Count(k => k.Current_Index <= 3),
                top10 = inMonth.Count(k => k.Current_Index <= 10),
                top20 = inMonth.Count(k => k.Current_Index <= 20),
            };
        });

        return Ok(result);
    }

    [HttpGet("recent-articles")]
    public async Task<IActionResult> GetRecentArticles()
    {
        var articles = await legacy.TSeoBaiViets
            .OrderByDescending(a => a.Create_Date)
            .Take(15)
            .Select(a => new
            {
                id        = a.ID_BaiViet,
                title     = a.Title,
                status    = a.Status == 1 ? "Published" : a.Status == 2 ? "Review" : "Draft",
                wordCount = (int?)null,
                createdAt = a.Create_Date,
            })
            .ToListAsync();

        return Ok(articles);
    }

    [HttpGet("recent-leads")]
    public async Task<IActionResult> GetRecentLeads()
    {
        var leads = await legacy.TCustomers
            .OrderByDescending(c => c.RegDate)
            .Take(20)
            .Select(c => new
            {
                id        = c.CustomerID,
                name      = c.CustomerName,
                phone     = c.Phone,
                source    = c.CustomerSource,
                statusInt = c.Status,
                createdAt = c.RegDate,
            })
            .ToListAsync();

        var mapped = leads.Select(c => new
        {
            c.id, c.name, c.phone, c.source, c.createdAt,
            status = c.statusInt switch { 1 => "Active", 2 => "Potential", 3 => "Inactive", _ => "Potential" },
        });

        return Ok(mapped);
    }
}
