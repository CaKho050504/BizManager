using BizManager.Infrastructure.Data;
using BizManager.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace BizManager.API.Controllers;

/// <summary>
/// Portal endpoints cho khách hàng xem + ký hợp đồng của họ.
/// Không yêu cầu quyền nội bộ — chỉ cần đăng nhập và có CustomerId trong JWT.
/// </summary>
[ApiController]
[Route("api/portal/contracts")]
[Authorize]
public class PortalContractController(AppDbContext db) : ControllerBase
{
    private async Task<Guid?> GetCurrentCustomerId()
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(userIdStr, out var userId)) return null;
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        return user?.CustomerId;
    }

    // GET /api/portal/contracts
    [HttpGet]
    public async Task<IActionResult> GetList()
    {
        var customerId = await GetCurrentCustomerId();
        if (customerId == null) return Forbid();

        var items = await db.Contracts
            .AsNoTracking()
            .Include(c => c.ContractType)
            .Where(c => c.CustomerId == customerId && !c.IsDeleted)
            .OrderByDescending(c => c.CreatedAt)
            .Select(c => new
            {
                c.Id,
                c.Code,
                c.Name,
                c.StartDate,
                c.EndDate,
                value      = c.Value,
                totalValue = c.TotalValue,
                c.Currency,
                status     = c.Status.ToString(),
                contractTypeName = c.ContractType != null ? c.ContractType.Name : null,
                c.SignedBy,
                c.SignedDate,
                c.SignatureUrl,
                c.Note,
                c.CreatedAt,
            })
            .ToListAsync();

        return Ok(items);
    }

    // GET /api/portal/contracts/{id}
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetDetail(Guid id)
    {
        var customerId = await GetCurrentCustomerId();
        if (customerId == null) return Forbid();

        var c = await db.Contracts
            .AsNoTracking()
            .Include(c => c.ContractType)
            .Where(c => c.Id == id && c.CustomerId == customerId && !c.IsDeleted)
            .Select(c => new
            {
                c.Id,
                c.Code,
                c.Name,
                c.StartDate,
                c.EndDate,
                value      = c.Value,
                taxRate    = c.TaxRate,
                taxAmount  = c.TaxAmount,
                totalValue = c.TotalValue,
                c.Currency,
                status     = c.Status.ToString(),
                contractTypeName = c.ContractType != null ? c.ContractType.Name : null,
                c.SignedBy,
                c.SignedDate,
                c.SignatureUrl,
                c.Note,
                c.CreatedAt,
            })
            .FirstOrDefaultAsync();

        if (c == null) return NotFound();
        return Ok(c);
    }

    // POST /api/portal/contracts/{id}/signature — Khách hàng ký hợp đồng
    [HttpPost("{id:guid}/signature")]
    public async Task<IActionResult> Sign(Guid id, [FromBody] PortalSignDto dto)
    {
        var customerId = await GetCurrentCustomerId();
        if (customerId == null) return Forbid();

        var contract = await db.Contracts
            .Where(c => c.Id == id && c.CustomerId == customerId && !c.IsDeleted)
            .FirstOrDefaultAsync();

        if (contract == null) return NotFound();
        if (contract.Status != ContractStatus.Draft)
            return BadRequest(new { message = "Chỉ có thể ký hợp đồng ở trạng thái Nháp." });

        if (string.IsNullOrWhiteSpace(dto.Base64Image))
            return BadRequest(new { message = "Không có dữ liệu chữ ký" });

        var base64Data = dto.Base64Image.Contains(',')
            ? dto.Base64Image.Split(',')[1]
            : dto.Base64Image;

        var bytes    = Convert.FromBase64String(base64Data);
        var folder   = Path.Combine("wwwroot", "uploads", "signatures");
        Directory.CreateDirectory(folder);
        var fileName = $"sig_{id:N}_{DateTime.UtcNow:yyyyMMddHHmmss}.png";
        var filePath = Path.Combine(folder, fileName);
        await System.IO.File.WriteAllBytesAsync(filePath, bytes);

        contract.SignatureUrl = $"/uploads/signatures/{fileName}";
        contract.SignedBy     = dto.SignedBy?.Trim() ?? User.Identity?.Name ?? "Khách hàng";
        contract.SignedDate   = dto.SignedDate ?? DateTime.UtcNow;
        contract.Status       = ContractStatus.Active;
        contract.ModifiedAt   = DateTime.UtcNow;
        contract.ModifiedBy   = User.Identity?.Name ?? "portal";

        await db.SaveChangesAsync();
        return Ok(new { signatureUrl = contract.SignatureUrl, message = "Ký hợp đồng thành công!" });
    }
}

public class PortalSignDto
{
    public string? Base64Image { get; set; }
    public string? SignedBy { get; set; }
    public DateTime? SignedDate { get; set; }
}
