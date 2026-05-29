using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BizManager.API.Controllers;

[ApiController]
[Authorize]
public class SupportTicketController : ControllerBase
{
    // /api/tickets — internal staff route
    [HttpGet("/api/tickets")]
    public IActionResult GetList([FromQuery] string? search, [FromQuery] string? status, [FromQuery] int page = 1, [FromQuery] int pageSize = 20)
        => Ok(new { total = 0, page, pageSize, items = Array.Empty<object>() });

    // /api/portal/tickets — customer portal route
    [HttpGet("/api/portal/tickets")]
    public IActionResult GetPortalList()
        => Ok(Array.Empty<object>());

    [HttpPost("/api/portal/tickets")]
    public IActionResult CreatePortalTicket()
        => StatusCode(StatusCodes.Status501NotImplemented, new { message = "AppClean không có bảng hỗ trợ. Tính năng đang phát triển." });

    [HttpGet("/api/tickets/{id}")]
    public IActionResult GetById(string id) => Ok(new { id, subject = "Chức năng đang phát triển", status = "Open", items = Array.Empty<object>() });

    [HttpPatch("/api/tickets/{id}/status")]
    [HttpPost("/api/tickets/{id}/comments")]
    [HttpPost("/api/tickets")]
    [HttpPut("/api/tickets/{id}")]
    // /api/support-tickets — legacy route alias
    [HttpGet("/api/support-tickets")]
    [HttpPost("/api/support-tickets")]
    [HttpPut("/api/support-tickets/{id}")]
    [HttpPost("/api/support-tickets/{id}/comments")]
    public IActionResult SupportTicketsNotSupported()
        => StatusCode(StatusCodes.Status501NotImplemented, new { message = "AppClean không có bảng hỗ trợ. Tính năng đang phát triển." });
}
