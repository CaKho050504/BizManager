using BizManager.Application.Common.Interfaces;
using Microsoft.Extensions.Configuration;
using OpenAI;
using OpenAI.Chat;

namespace BizManager.Infrastructure.Services.AI;

public class GptService(IConfiguration config) : IAiService
{
    private readonly ChatClient _client = new(
        model: config["OpenAI:Model"] ?? "gpt-4o-mini",
        apiKey: config["OpenAI:ApiKey"]!
    );

    public async Task<string> GenerateArticleAsync(string keyword, string? instructions, CancellationToken ct = default)
    {
        var prompt = $"""
            Viết bài viết SEO chuyên nghiệp bằng tiếng Việt về chủ đề: "{keyword}"
            Yêu cầu:
            - Tiêu đề hấp dẫn, có chứa từ khóa
            - Nội dung 800-1200 từ, có heading H2/H3
            - Kết luận rõ ràng
            {(instructions != null ? $"Lưu ý thêm: {instructions}" : "")}
            """;

        var response = await _client.CompleteChatAsync(
            [new UserChatMessage(prompt)], cancellationToken: ct);

        return response.Value.Content[0].Text;
    }

    public async Task<string> GenerateMetaDescriptionAsync(string title, string content, CancellationToken ct = default)
    {
        var prompt = $"Viết meta description SEO dưới 160 ký tự cho bài: \"{title}\". Tóm tắt: {content[..Math.Min(200, content.Length)]}";
        var response = await _client.CompleteChatAsync(
            [new UserChatMessage(prompt)], cancellationToken: ct);
        return response.Value.Content[0].Text;
    }
}
