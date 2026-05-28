using BizManager.Application.Common.Interfaces;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Serialization;

namespace BizManager.Infrastructure.Services.AI;

public class OpenRouterService(IConfiguration config, IHttpClientFactory httpClientFactory, ILogger<OpenRouterService> logger) : IAiService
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
                [new OpenRouterMessage("user", prompt, null)],
                _maxTokens,
                0.7
            ))
        };

        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _apiKey);
        request.Headers.TryAddWithoutValidation("HTTP-Referer", "http://localhost:5173");
        request.Headers.TryAddWithoutValidation("X-Title", "BizManager");

        HttpResponseMessage response;
        string rawBody;
        try
        {
            response = await http.SendAsync(request, ct);
            rawBody  = await response.Content.ReadAsStringAsync(ct);
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new TimeoutException("OpenRouter phản hồi quá lâu. Vui lòng thử lại hoặc giảm độ dài bài viết.");
        }

        using (response)
        {
            OpenRouterChatResponse? result;
            try { result = System.Text.Json.JsonSerializer.Deserialize<OpenRouterChatResponse>(rawBody); }
            catch { result = null; }

            if (!response.IsSuccessStatusCode)
            {
                var error = result?.Error?.Message ?? response.ReasonPhrase ?? "OpenRouter request failed";
                logger.LogError("OpenRouter HTTP {Status}: {Error}\nBody: {Body}", (int)response.StatusCode, error, rawBody);
                throw new InvalidOperationException($"OpenRouter lỗi ({(int)response.StatusCode}): {error}");
            }

            var msg = result?.Choices?.FirstOrDefault()?.Message;

            // Reasoning models put the final answer in `reasoning` when `content` is empty
            var text = msg?.Content?.Trim();
            if (string.IsNullOrWhiteSpace(text))
                text = msg?.Reasoning?.Trim();

            if (string.IsNullOrWhiteSpace(text))
            {
                logger.LogError("OpenRouter returned empty content. Raw: {Body}", rawBody);
                throw new InvalidOperationException("OpenRouter không trả về nội dung. Vui lòng thử lại.");
            }

            return text;
        }
    }

    private sealed record OpenRouterChatRequest(
        [property: JsonPropertyName("model")] string Model,
        [property: JsonPropertyName("messages")] IReadOnlyList<OpenRouterMessage> Messages,
        [property: JsonPropertyName("max_tokens")] int MaxTokens,
        [property: JsonPropertyName("temperature")] double Temperature
    );

    private sealed record OpenRouterMessage(
        [property: JsonPropertyName("role")]      string  Role,
        [property: JsonPropertyName("content")]   string? Content,
        [property: JsonPropertyName("reasoning")] string? Reasoning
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
