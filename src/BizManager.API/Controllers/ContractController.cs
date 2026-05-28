using BizManager.Domain.Entities;
using BizManager.Domain.Enums;
using BizManager.Infrastructure.Data;
using BizManager.API.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/contracts")]
[Authorize]
[RequirePermission("contract.view")]
public class ContractController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] Guid? customerId,
        [FromQuery] Guid? contractTypeId,
        [FromQuery] DateTime? startFrom,
        [FromQuery] DateTime? startTo,
        [FromQuery] DateTime? endFrom,
        [FromQuery] DateTime? endTo,
        [FromQuery] decimal? minValue,
        [FromQuery] decimal? maxValue,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var q = db.Contracts
            .Include(c => c.Customer)
            .Include(c => c.ContractType)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            q = q.Where(c => c.Code.Contains(s) ||
                             (c.Name != null && c.Name.Contains(s)) ||
                             c.Customer.Name.Contains(s));
        }

        if (Enum.TryParse<ContractStatus>(status, out var statusEnum))
            q = q.Where(c => c.Status == statusEnum);

        if (customerId.HasValue)
            q = q.Where(c => c.CustomerId == customerId);

        if (contractTypeId.HasValue)
            q = q.Where(c => c.ContractTypeId == contractTypeId);

        if (startFrom.HasValue)
            q = q.Where(c => c.StartDate >= startFrom.Value);

        if (startTo.HasValue)
            q = q.Where(c => c.StartDate <= startTo.Value);

        if (endFrom.HasValue)
            q = q.Where(c => c.EndDate >= endFrom.Value);

        if (endTo.HasValue)
            q = q.Where(c => c.EndDate <= endTo.Value);

        if (minValue.HasValue)
            q = q.Where(c => c.Value >= minValue);

        if (maxValue.HasValue)
            q = q.Where(c => c.Value <= maxValue);

        var total = await q.CountAsync();
        var items = await q
            .OrderByDescending(c => c.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new
            {
                c.Id,
                c.Code,
                c.Name,
                customerId = c.CustomerId,
                customerName = c.Customer.Name,
                contractTypeId = c.ContractTypeId,
                contractTypeName = c.ContractType.Name,
                c.StartDate,
                c.EndDate,
                c.Value,
                c.TaxRate,
                c.TaxAmount,
                c.TotalValue,
                c.Currency,
                status = c.Status.ToString(),
                c.SignedBy,
                c.SignedDate,
                c.SignatureUrl,
                c.Note,
                c.CreatedAt,
                c.ModifiedAt,
            })
            .ToListAsync();

        return Ok(new { total, items });
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id)
    {
        var c = await db.Contracts
            .Include(c => c.Customer)
            .Include(c => c.ContractType)
            .FirstOrDefaultAsync(c => c.Id == id);

        if (c == null) return NotFound();

        return Ok(new
        {
            c.Id,
            c.Code,
            c.Name,
            customerId = c.CustomerId,
            customerName = c.Customer.Name,
            contractTypeId = c.ContractTypeId,
            contractTypeName = c.ContractType.Name,
            c.StartDate,
            c.EndDate,
            c.Value,
            c.TaxRate,
            c.TaxAmount,
            c.TotalValue,
            c.Currency,
            status = c.Status.ToString(),
            c.SignedBy,
            c.SignedDate,
            c.SignatureUrl,
            c.Note,
            c.CreatedAt,
            c.ModifiedAt,
        });
    }

    [HttpPost]
    [RequirePermission("contract.create")]
    public async Task<IActionResult> Create([FromBody] ContractUpsertDto dto)
    {
        if (!Enum.TryParse<ContractStatus>(dto.Status, out var statusEnum))
            statusEnum = ContractStatus.Draft;

        var contract = new Contract
        {
            Code           = dto.Code.Trim(),
            Name           = dto.Name?.Trim(),
            CustomerId     = dto.CustomerId,
            ContractTypeId = dto.ContractTypeId,
            StartDate      = dto.StartDate,
            EndDate        = dto.EndDate,
            Value          = dto.Value,
            TaxRate        = dto.TaxRate,
            TaxAmount      = dto.TaxRate.HasValue ? Math.Round(dto.Value * dto.TaxRate.Value / 100, 0) : null,
            TotalValue     = dto.TaxRate.HasValue ? dto.Value + Math.Round(dto.Value * dto.TaxRate.Value / 100, 0) : dto.Value,
            Currency       = string.IsNullOrWhiteSpace(dto.Currency) ? "VND" : dto.Currency,
            Status         = statusEnum,
            SignedBy       = dto.SignedBy?.Trim(),
            SignedDate     = dto.SignedDate,
            Note           = dto.Note?.Trim(),
            CreatedBy      = User.Identity?.Name ?? "system",
        };

        db.Contracts.Add(contract);
        await db.SaveChangesAsync();
        return Ok(new { contract.Id, contract.Code });
    }

    [HttpPut("{id:guid}")]
    [RequirePermission("contract.edit")]
    public async Task<IActionResult> Update(Guid id, [FromBody] ContractUpsertDto dto)
    {
        var contract = await db.Contracts.FirstOrDefaultAsync(c => c.Id == id);
        if (contract == null) return NotFound();

        if (!Enum.TryParse<ContractStatus>(dto.Status, out var statusEnum))
            statusEnum = contract.Status;

        contract.Code           = dto.Code.Trim();
        contract.Name           = dto.Name?.Trim();
        contract.CustomerId     = dto.CustomerId;
        contract.ContractTypeId = dto.ContractTypeId;
        contract.StartDate      = dto.StartDate;
        contract.EndDate        = dto.EndDate;
        contract.Value          = dto.Value;
        contract.TaxRate        = dto.TaxRate;
        contract.TaxAmount      = dto.TaxRate.HasValue ? Math.Round(dto.Value * dto.TaxRate.Value / 100, 0) : null;
        contract.TotalValue     = dto.TaxRate.HasValue ? dto.Value + Math.Round(dto.Value * dto.TaxRate.Value / 100, 0) : dto.Value;
        contract.Currency       = string.IsNullOrWhiteSpace(dto.Currency) ? "VND" : dto.Currency;
        contract.Status         = statusEnum;
        contract.SignedBy       = dto.SignedBy?.Trim();
        contract.SignedDate     = dto.SignedDate;
        contract.Note           = dto.Note?.Trim();
        contract.ModifiedAt     = DateTime.UtcNow;
        contract.ModifiedBy     = User.Identity?.Name ?? "system";

        await db.SaveChangesAsync();
        return Ok(new { contract.Id });
    }

    [HttpPatch("{id:guid}/status")]
    [RequirePermission("contract.edit")]
    public async Task<IActionResult> UpdateStatus(Guid id, [FromBody] ContractStatusDto dto)
    {
        var contract = await db.Contracts.FirstOrDefaultAsync(c => c.Id == id);
        if (contract == null) return NotFound();

        if (!Enum.TryParse<ContractStatus>(dto.Status, out var statusEnum))
            return BadRequest("Trạng thái không hợp lệ");

        contract.Status     = statusEnum;
        contract.ModifiedAt = DateTime.UtcNow;
        contract.ModifiedBy = User.Identity?.Name ?? "system";

        await db.SaveChangesAsync();
        return Ok(new { contract.Id, status = contract.Status.ToString() });
    }

    [HttpDelete("{id:guid}")]
    [RequirePermission("contract.delete")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var contract = await db.Contracts.FirstOrDefaultAsync(c => c.Id == id);
        if (contract == null) return NotFound();

        db.Contracts.Remove(contract);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("types")]
    public async Task<IActionResult> GetTypes()
    {
        var types = await db.ContractTypes
            .OrderBy(t => t.Name)
            .Select(t => new { t.Id, t.Name, t.Description })
            .ToListAsync();
        return Ok(types);
    }

    [HttpPost("types")]
    [RequirePermission("contract.create")]
    public async Task<IActionResult> CreateType([FromBody] ContractTypeUpsertDto dto)
    {
        var name = dto.Name.Trim();
        if (await db.ContractTypes.AnyAsync(t => t.Name == name))
            return BadRequest(new { message = "Tên loại hợp đồng đã tồn tại." });

        var type = new ContractType
        {
            Name = name,
            Description = dto.Description?.Trim(),
            CreatedBy = User.Identity?.Name ?? "system"
        };
        db.ContractTypes.Add(type);
        await db.SaveChangesAsync();
        return Ok(new { type.Id, type.Name, type.Description });
    }

    [HttpPut("types/{typeId:guid}")]
    [RequirePermission("contract.edit")]
    public async Task<IActionResult> UpdateType(Guid typeId, [FromBody] ContractTypeUpsertDto dto)
    {
        var type = await db.ContractTypes.FindAsync(typeId);
        if (type == null) return NotFound();

        var name = dto.Name.Trim();
        if (await db.ContractTypes.AnyAsync(t => t.Id != typeId && t.Name == name))
            return BadRequest(new { message = "Tên loại hợp đồng đã tồn tại." });

        type.Name = name;
        type.Description = dto.Description?.Trim();
        type.ModifiedAt = DateTime.UtcNow;
        type.ModifiedBy = User.Identity?.Name ?? "system";
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("types/{typeId:guid}")]
    [RequirePermission("contract.delete")]
    public async Task<IActionResult> DeleteType(Guid typeId)
    {
        var type = await db.ContractTypes
            .Include(t => t.Contracts)
            .FirstOrDefaultAsync(t => t.Id == typeId);
        if (type == null) return NotFound();
        if (type.Contracts.Count > 0)
            return BadRequest(new { message = "Loại hợp đồng đang được sử dụng, không thể xóa." });

        db.ContractTypes.Remove(type);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("{id:guid}/signature")]
    [RequirePermission("contract.edit")]
    public async Task<IActionResult> SaveSignature(Guid id, [FromBody] SaveSignatureDto dto)
    {
        var contract = await db.Contracts.FirstOrDefaultAsync(c => c.Id == id);
        if (contract == null) return NotFound();

        string signatureUrl;

        if (!string.IsNullOrWhiteSpace(dto.Base64Image))
        {
            // Save base64 image to disk
            var base64Data = dto.Base64Image.Contains(',')
                ? dto.Base64Image.Split(',')[1]
                : dto.Base64Image;

            var bytes    = Convert.FromBase64String(base64Data);
            var folder   = Path.Combine("wwwroot", "uploads", "signatures");
            Directory.CreateDirectory(folder);
            var fileName = $"sig_{id:N}_{DateTime.UtcNow:yyyyMMddHHmmss}.png";
            var filePath = Path.Combine(folder, fileName);
            await System.IO.File.WriteAllBytesAsync(filePath, bytes);
            signatureUrl = $"/uploads/signatures/{fileName}";
        }
        else
        {
            return BadRequest(new { message = "Không có dữ liệu chữ ký" });
        }

        contract.SignatureUrl = signatureUrl;
        contract.SignedBy     = dto.SignedBy?.Trim() ?? contract.SignedBy;
        contract.SignedDate   = dto.SignedDate ?? DateTime.UtcNow;
        contract.Status       = ContractStatus.Active;
        contract.ModifiedAt   = DateTime.UtcNow;
        contract.ModifiedBy   = User.Identity?.Name ?? "system";

        await db.SaveChangesAsync();
        return Ok(new { signatureUrl, message = "Đã lưu chữ ký thành công" });
    }

    [HttpDelete("{id:guid}/signature")]
    [RequirePermission("contract.edit")]
    public async Task<IActionResult> ClearSignature(Guid id)
    {
        var contract = await db.Contracts.FirstOrDefaultAsync(c => c.Id == id);
        if (contract == null) return NotFound();

        contract.SignatureUrl = null;
        contract.ModifiedAt   = DateTime.UtcNow;
        contract.ModifiedBy   = User.Identity?.Name ?? "system";

        await db.SaveChangesAsync();
        return Ok(new { message = "Đã xóa chữ ký" });
    }
}

public class SaveSignatureDto
{
    public string? Base64Image { get; set; }
    public string? SignedBy { get; set; }
    public DateTime? SignedDate { get; set; }
}

public class ContractUpsertDto
{
    public string Code { get; set; } = string.Empty;
    public string? Name { get; set; }
    public Guid CustomerId { get; set; }
    public Guid ContractTypeId { get; set; }
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public decimal Value { get; set; }
    public decimal? TaxRate { get; set; }
    public string? Currency { get; set; }
    public string? Status { get; set; }
    public string? SignedBy { get; set; }
    public DateTime? SignedDate { get; set; }
    public string? Note { get; set; }
}

public record ContractStatusDto(string Status);

public record ContractTypeUpsertDto(string Name, string? Description);
