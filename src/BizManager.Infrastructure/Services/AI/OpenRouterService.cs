using BizManager.Application.Common.Interfaces;
using Microsoft.Extensions.Configuration;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Serialization;

namespace BizManager.Infrastructure.Services.AI;

public class OpenRouterService(IConfiguration config, IHttpClientFactory httpClientFactory) : IAiService
{
    private readonly string _apiKey = config["OpenRouter:ApiKey"]
        ?? throw new InvalidOperationException("OpenRouter:ApiKey chưa được cấu hình.");
    private readonly string _model = config["OpenRouter:Model"] ?? "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free";
    private readonly string _baseUrl = (config["OpenRouter:BaseUrl"] ?? "https://openrouter.ai/api/v1").TrimEnd('/');
    private readonly int _maxTokens = config.GetValue("OpenRouter:MaxTokens", 3000);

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

        return await CompleteAsync(prompt, ct);
    }

    public async Task<string> GenerateMetaDescriptionAsync(string title, string content, CancellationToken ct = default)
    {
        var prompt = $"Viết meta description SEO dưới 160 ký tự cho bài: \"{title}\". Tóm tắt: {content[..Math.Min(200, content.Length)]}";
        return await CompleteAsync(prompt, ct);
    }

    private async Task<string> CompleteAsync(string prompt, CancellationToken ct)
    {
        var http = httpClientFactory.CreateClient("OpenRouter");
        using var request = new HttpRequestMessage(HttpMethod.Post, $"{_baseUrl}/chat/completions")
        {
            Content = JsonContent.Create(new OpenRouterChatRequest(
                _model,
                [new OpenRouterMessage("user", prompt)],
                _maxTokens,
                0.7
            ))
        };

        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _apiKey);
        request.Headers.TryAddWithoutValidation("HTTP-Referer", "http://localhost:5173");
        request.Headers.TryAddWithoutValidation("X-Title", "BizManager");

        OpenRouterChatResponse? result;
        HttpResponseMessage response;
        try
        {
            response = await http.SendAsync(request, ct);
            result = await response.Content.ReadFromJsonAsync<OpenRouterChatResponse>(cancellationToken: ct);
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new TimeoutException("OpenRouter phản hồi quá lâu. Vui lòng thử lại hoặc giảm độ dài bài viết.");
        }

        using (response)
        {
            if (!response.IsSuccessStatusCode)
            {
                var error = result?.Error?.Message ?? response.ReasonPhrase ?? "OpenRouter request failed";
                throw new InvalidOperationException($"OpenRouter lỗi ({(int)response.StatusCode}): {error}");
            }

            return result?.Choices?.FirstOrDefault()?.Message?.Content?.Trim()
                ?? throw new InvalidOperationException("OpenRouter không trả về nội dung.");
        }
    }

    private sealed record OpenRouterChatRequest(
        [property: JsonPropertyName("model")] string Model,
        [property: JsonPropertyName("messages")] IReadOnlyList<OpenRouterMessage> Messages,
        [property: JsonPropertyName("max_tokens")] int MaxTokens,
        [property: JsonPropertyName("temperature")] double Temperature
    );

    private sealed record OpenRouterMessage(
        [property: JsonPropertyName("role")] string Role,
        [property: JsonPropertyName("content")] string Content
    );

    private sealed record OpenRouterChatResponse(
        [property: JsonPropertyName("choices")] IReadOnlyList<OpenRouterChoice>? Choices,
        [property: JsonPropertyName("error")] OpenRouterError? Error
    );

    private sealed record OpenRouterChoice(
        [property: JsonPropertyName("message")] OpenRouterMessage? Message
    );

    private sealed record OpenRouterError(
        [property: JsonPropertyName("message")] string? Message
    );
}
