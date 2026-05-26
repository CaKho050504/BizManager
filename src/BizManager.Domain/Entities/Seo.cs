using BizManager.Domain.Common;
using BizManager.Domain.Enums;

namespace BizManager.Domain.Entities;

public class SeoKeyword : BaseEntity
{
    public string Keyword { get; set; } = string.Empty;
    public int? SearchVolume { get; set; }
    public int? Difficulty { get; set; }
    public KeywordStatus Status { get; set; } = KeywordStatus.Active;
    public string? Note { get; set; }

    public Guid? CategoryId { get; set; }
    public SeoCategory? Category { get; set; }
    public ICollection<SeoArticle> Articles { get; set; } = [];
    public ICollection<SeoLog> Logs { get; set; } = [];
}

public class SeoArticle : BaseEntity
{
    public string Title { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public string? MetaDescription { get; set; }
    public string? Slug { get; set; }
    public ArticleStatus Status { get; set; } = ArticleStatus.Draft;
    public bool AiGenerated { get; set; } = false;
    public string? AiModel { get; set; }

    public Guid KeywordId { get; set; }
    public SeoKeyword Keyword { get; set; } = null!;
}

public class SeoCategory : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public Guid? ParentId { get; set; }
    public SeoCategory? Parent { get; set; }
    public ICollection<SeoCategory> Children { get; set; } = [];
    public ICollection<SeoKeyword> Keywords { get; set; } = [];
}

public class SeoLog : BaseEntity
{
    public Guid KeywordId { get; set; }
    public SeoKeyword Keyword { get; set; } = null!;
    public string Action { get; set; } = string.Empty;
    public string? Detail { get; set; }
}
