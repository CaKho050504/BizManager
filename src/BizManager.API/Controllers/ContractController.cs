using BizManager.Infrastructure.Data;
using BizManager.Infrastructure.Data.Legacy;
using BizManager.API.Authorization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BizManager.API.Controllers;

[ApiController]
[Route("api/contracts")]
[Authorize]
[RequirePermission("contract.view")]
public class ContractController(AppDbContext db, LegacyDbContext legacy) : ControllerBase
{
    private static string MapContractStatus(int status) => status switch
    {
        1 => "Active",
        2 => "Expired",
        3 => "Terminated",
        0 => "Draft",
        _ => "Draft",
    };

    [HttpGet]
    public async Task<IActionResult> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] long? customerId,
        [FromQuery] DateTime? startFrom,
        [FromQuery] DateTime? startTo,
        [FromQuery] DateTime? endFrom,
        [FromQuery] DateTime? endTo,
        [FromQuery] decimal? minValue,
        [FromQuery] decimal? maxValue,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var q = legacy.TContracts.AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            q = q.Where(c => c.ContractCode != null && c.ContractCode.Contains(s));
        }

        if (!string.IsNullOrWhiteSpace(status) && int.TryParse(status, out var statusInt))
            q = q.Where(c => c.Status == statusInt);

        if (customerId.HasValue)
            q = q.Where(c => c.CustomerID == customerId.Value);

        if (startFrom.HasValue)
            q = q.Where(c => c.BeginDate >= startFrom.Value);
        if (startTo.HasValue)
            q = q.Where(c => c.BeginDate <= startTo.Value);

        if (endFrom.HasValue)
            q = q.Where(c => c.EndDate >= endFrom.Value);
        if (endTo.HasValue)
            q = q.Where(c => c.EndDate <= endTo.Value);

        if (minValue.HasValue)
            q = q.Where(c => c.Total >= minValue.Value);
        if (maxValue.HasValue)
            q = q.Where(c => c.Total <= maxValue.Value);

        var total = await q.CountAsync();
        var items = await q
            .OrderByDescending(c => c.Create_Date)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new
            {
                id          = c.ContractID,
                code        = c.ContractCode,
                customerId  = c.CustomerID,
                totalValue  = c.Total,
                vat         = c.VAT,
                valueBefTax = c.ValueBefTax,
                startDate   = c.BeginDate,
                endDate     = c.EndDate,
                signDate    = c.SignDate,
                domain      = c.Domain,
                note        = c.Note,
                statusInt   = c.Status,
                createDate  = c.Create_Date,
            })
            .ToListAsync();

        var mapped = items.Select(c => new
        {
            c.id, c.code, c.customerId, c.totalValue, c.vat, c.valueBefTax,
            c.startDate, c.endDate, c.signDate, c.domain, c.note, c.createDate,
            status = MapContractStatus(c.statusInt),
        });

        return Ok(new { total, items = mapped });
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        var c = await legacy.TContracts.AsNoTracking()
            .FirstOrDefaultAsync(x => x.ContractID == id);

        if (c == null) return NotFound();

        return Ok(new
        {
            id          = c.ContractID,
            code        = c.ContractCode,
            customerId  = c.CustomerID,
            totalValue  = c.Total,
            vat         = c.VAT,
            valueBefTax = c.ValueBefTax,
            startDate   = c.BeginDate,
            endDate     = c.EndDate,
            expireDate  = c.Expire_Date,
            signDate    = c.SignDate,
            domain      = c.Domain,
            note        = c.Note,
            createDate  = c.Create_Date,
            status      = MapContractStatus(c.Status),
        });
    }

    [HttpPost]
    [RequirePermission("contract.create")]
    public async Task<IActionResult> Create([FromBody] LegacyContractUpsertDto dto)
    {
        var contract = new TContract
        {
            CustomerID    = dto.CustomerId,
            ContractCode  = dto.Code.Trim(),
            ValueBefTax   = dto.ValueBefTax,
            VAT           = dto.Vat,
            Total         = dto.TotalValue,
            BeginDate     = dto.StartDate,
            EndDate       = dto.EndDate,
            SignDate       = dto.SignDate,
            Domain        = dto.Domain?.Trim(),
            Note          = dto.Note?.Trim(),
            Status        = dto.StatusInt,
            Create_Date   = DateTime.UtcNow,
        };

        legacy.TContracts.Add(contract);
        await legacy.SaveChangesAsync();
        return Ok(new { id = contract.ContractID, code = contract.ContractCode });
    }

    [HttpPut("{id:int}")]
    [RequirePermission("contract.edit")]
    public async Task<IActionResult> Update(int id, [FromBody] LegacyContractUpsertDto dto)
    {
        var contract = await legacy.TContracts.FindAsync(id);
        if (contract == null) return NotFound();

        contract.CustomerID   = dto.CustomerId;
        contract.ContractCode = dto.Code.Trim();
        contract.ValueBefTax  = dto.ValueBefTax;
        contract.VAT          = dto.Vat;
        contract.Total        = dto.TotalValue;
        contract.BeginDate    = dto.StartDate;
        contract.EndDate      = dto.EndDate;
        contract.SignDate      = dto.SignDate;
        contract.Domain       = dto.Domain?.Trim();
        contract.Note         = dto.Note?.Trim();
        contract.Status       = dto.StatusInt;

        await legacy.SaveChangesAsync();
        return Ok(new { id = contract.ContractID });
    }

    [HttpPatch("{id:int}/status")]
    [RequirePermission("contract.edit")]
    public async Task<IActionResult> UpdateStatus(int id, [FromBody] LegacyContractStatusDto dto)
    {
        var contract = await legacy.TContracts.FindAsync(id);
        if (contract == null) return NotFound();

        contract.Status = dto.StatusInt;
        await legacy.SaveChangesAsync();
        return Ok(new { id = contract.ContractID, status = MapContractStatus(contract.Status) });
    }

    [HttpDelete("{id:int}")]
    [RequirePermission("contract.delete")]
    public async Task<IActionResult> Delete(int id)
    {
        var contract = await legacy.TContracts.FindAsync(id);
        if (contract == null) return NotFound();

        legacy.TContracts.Remove(contract);
        await legacy.SaveChangesAsync();
        return NoContent();
    }

    // ContractTypes now live in AppDbContext (BizManager-owned lookup)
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

        var type = new BizManager.Domain.Entities.ContractType
        {
            Name        = name,
            Description = dto.Description?.Trim(),
            CreatedBy   = User.Identity?.Name ?? "system"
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

        type.Name        = name;
        type.Description = dto.Description?.Trim();
        type.ModifiedAt  = DateTime.UtcNow;
        type.ModifiedBy  = User.Identity?.Name ?? "system";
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
}

// ── DTOs ───────────────────────────────────────────────────────────────────────

public class LegacyContractUpsertDto
{
    public string Code { get; set; } = string.Empty;
    public long CustomerId { get; set; }
    public decimal? ValueBefTax { get; set; }
    public int? Vat { get; set; }
    public decimal? TotalValue { get; set; }
    public DateTime? StartDate { get; set; }
    public DateTime? EndDate { get; set; }
    public DateTime? SignDate { get; set; }
    public string? Domain { get; set; }
    public string? Note { get; set; }
    public int StatusInt { get; set; }
}

public record LegacyContractStatusDto(int StatusInt);

public record ContractTypeUpsertDto(string Name, string? Description);
