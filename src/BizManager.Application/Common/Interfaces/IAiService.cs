namespace BizManager.Application.Common.Interfaces;

public interface IAiService
{
    Task<string> GenerateArticleAsync(string keyword, string? instructions, CancellationToken ct = default);
    Task<string> GenerateMetaDescriptionAsync(string title, string content, CancellationToken ct = default);
}
