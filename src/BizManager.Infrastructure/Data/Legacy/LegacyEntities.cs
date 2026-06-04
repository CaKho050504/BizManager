using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace BizManager.Infrastructure.Data.Legacy;

// ── USERS ──────────────────────────────────────────────────────────────────────

[Table("USERS")]
public class TUser
{
    [Key] public int ID { get; set; }
    public string? USER_NAME { get; set; }
    public string? USER_HASH { get; set; }
    public string? FIRST_NAME { get; set; }
    public string? LAST_NAME { get; set; }
    public string? STATUS { get; set; }
    public bool? DELETED { get; set; }
    public bool? IS_ADMIN { get; set; }
}

// ── TCustomer ──────────────────────────────────────────────────────────────────

[Table("TCustomer")]
public class TCustomer
{
    [Key][Column("CustomerID")] public long CustomerID { get; set; }
    [Column("CustomerCode")] public string? CustomerCode { get; set; }
    [Column("CustomerName")] public string CustomerName { get; set; } = string.Empty;
    [Column("Phone")] public string? Phone { get; set; }
    [Column("Tel")] public string? Tel { get; set; }
    [Column("Email")] public string? Email { get; set; }
    [Column("Address1")] public string? Address1 { get; set; }
    [Column("TaxCode")] public string? TaxCode { get; set; }
    [Column("Nguoi_Dai_Dien")] public string? Nguoi_Dai_Dien { get; set; }
    [Column("ContactName")] public string? ContactName { get; set; }
    [Column("ContactEmail")] public string? ContactEmail { get; set; }
    [Column("ContactPhone")] public string? ContactPhone { get; set; }
    [Column("Status")] public int? Status { get; set; }
    [Column("CustomerSource")] public string? CustomerSource { get; set; }
    [Column("Note")] public string? Note { get; set; }
    [Column("RegDate")] public DateTime? RegDate { get; set; }
    [Column("Modify_Date")] public DateTime? Modify_Date { get; set; }
    [Column("Login_UserName")] public string? Login_UserName { get; set; }
    [Column("Login_Password")] public string? Login_Password { get; set; }
}

// ── TContract ─────────────────────────────────────────────────────────────────

[Table("TContract")]
public class TContract
{
    [Key]
    [Column("ContractID")]
    public int ContractID { get; set; }

    [Column("CustomerID")]
    public long CustomerID { get; set; }

    [Column("ContractCode")]
    public string? ContractCode { get; set; }

    [Column("ContactTypeID")]
    public int? ContactTypeID { get; set; }

    [Column("ValueBefTax")]
    public decimal? ValueBefTax { get; set; }

    [Column("VAT")]
    public int? VAT { get; set; }

    [Column("Total")]
    public decimal? Total { get; set; }

    [Column("SignDate")]
    public DateTime? SignDate { get; set; }

    [Column("BeginDate")]
    public DateTime? BeginDate { get; set; }

    [Column("EndDate")]
    public DateTime? EndDate { get; set; }

    [Column("Note")]
    public string? Note { get; set; }

    [Column("Status")]
    public int Status { get; set; }

    [Column("UserID")]
    public int? UserID { get; set; }

    [Column("Create_Date")]
    public DateTime? Create_Date { get; set; }

    [Column("Domain")]
    public string? Domain { get; set; }

    [Column("Expire_Date")]
    public DateTime? Expire_Date { get; set; }
}

// ── TProject ──────────────────────────────────────────────────────────────────

[Table("TProject")]
public class TProject
{
    [Key]
    [Column("ProjectID")]
    public int ProjectID { get; set; }

    [Column("Name")]
    public string Name { get; set; } = string.Empty;

    [Column("CustomerID")]
    public int? CustomerID { get; set; }

    [Column("RegDate")]
    public DateTime? RegDate { get; set; }

    [Column("StartDate")]
    public DateTime? StartDate { get; set; }

    [Column("EndDate")]
    public DateTime? EndDate { get; set; }

    [Column("ProjectTypeID")]
    public int? ProjectTypeID { get; set; }

    [Column("Domain")]
    public string? Domain { get; set; }

    [Column("Status")]
    public int Status { get; set; }

    [Column("EmployeeID")]
    public int? EmployeeID { get; set; }

    [Column("SortOrder")]
    public int SortOrder { get; set; }

    [Column("Note")]
    public string? Note { get; set; }
}

// ── TDataForSEO_Keyword ───────────────────────────────────────────────────────

[Table("TDataForSEO_Keyword")]
public class TDataForSeoKeyword
{
    [Key]
    [Column("ID")]
    public int ID { get; set; }

    [Column("Keyword")]
    public string? Keyword { get; set; }

    [Column("LocationName")]
    public string? LocationName { get; set; }

    [Column("LanguageCode")]
    public string? LanguageCode { get; set; }

    [Column("SeDomain")]
    public string? SeDomain { get; set; }

    [Column("Status")]
    public string? Status { get; set; }

    [Column("Rank_Current")]
    public int? Rank_Current { get; set; }

    [Column("Rank_Last")]
    public int? Rank_Last { get; set; }

    [Column("TargetDomain")]
    public string? TargetDomain { get; set; }

    [Column("Customer_ID")]
    public int? Customer_ID { get; set; }

    [Column("Website_ID")]
    public int? Website_ID { get; set; }

    [Column("Note")]
    public string? Note { get; set; }

    [Column("CreatedAt")]
    public DateTime? CreatedAt { get; set; }

    [Column("ResultAt")]
    public DateTime? ResultAt { get; set; }
}

// ── TEmployee ─────────────────────────────────────────────────────────────────

[Table("TEmployee")]
public class TEmployee
{
    [Key]
    [Column("EmpID")]
    public int EmpID { get; set; }

    [Column("EmpCode")]
    public string? EmpCode { get; set; }

    [Column("EmpName")]
    public string EmpName { get; set; } = string.Empty;

    [Column("Phone")]
    public string? Phone { get; set; }

    [Column("Tel")]
    public string? Tel { get; set; }

    [Column("Address1")]
    public string? Address1 { get; set; }

    [Column("Status")]
    public int Status { get; set; }

    [Column("JobTitleID")]
    public int? JobTitleID { get; set; }

    [Column("TeamID")]
    public int? TeamID { get; set; }

    [Column("InputingDate")]
    public DateTime? InputingDate { get; set; }
}

// ── TSEO_BaiViet ──────────────────────────────────────────────────────────────

[Table("TSEO_BaiViet")]
public class TSeoBaiViet
{
    [Key][Column("ID_BaiViet")] public long ID_BaiViet { get; set; }
    [Column("ID_Keyword")] public int? ID_Keyword { get; set; }
    [Column("Title")] public string? Title { get; set; }
    [Column("Content")] public string? Content { get; set; }
    [Column("Status")] public int? Status { get; set; }
    [Column("StaffID")] public int? StaffID { get; set; }
    [Column("Create_Date")] public DateTime? Create_Date { get; set; }
    [Column("Finish_Date")] public DateTime? Finish_Date { get; set; }
    [Column("Link_Detail")] public string? Link_Detail { get; set; }
    [Column("MetaTitle")] public string? MetaTitle { get; set; }
    [Column("MetaDescription")] public string? MetaDescription { get; set; }
    [Column("Str1")] public string? Str1 { get; set; }
    [Column("MucLuc")] public string? MucLuc { get; set; }
    [Column("Modify_Date")] public DateTime? Modify_Date { get; set; }
    [Column("Reg_ID")] public int? Reg_ID { get; set; }
    [Column("Modify_ID")] public int? Modify_ID { get; set; }
}

// ── TSEO_Category_BaiViet ────────────────────────────────────────────────────

[Table("TSEO_Category_BaiViet")]
public class TSeoCategoryBaiViet
{
    [Key][Column("ID")] public int ID { get; set; }
    [Column("CateID")] public int? CateID { get; set; }
    [Column("Name")] public string? Name { get; set; }
    [Column("Description")] public string? Description { get; set; }
    [Column("Status")] public int? Status { get; set; }
    [Column("Slug")] public string? Slug { get; set; }
    [Column("Type")] public string? Type { get; set; }
}

// ── TSEO_Keyword ─────────────────────────────────────────────────────────────

[Table("TSEO_Keyword")]
public class TSeoKeyword
{
    [Key][Column("ID_Keyword")] public int ID_Keyword { get; set; }
    [Column("SEO_ID")] public int? SEO_ID { get; set; }
    [Column("Keyword")] public string? Keyword { get; set; }
    [Column("Chi_Phi")] public decimal? Chi_Phi { get; set; }
    [Column("Current_Index")] public int? Current_Index { get; set; }
    [Column("Last_Index")] public int? Last_Index { get; set; }
    [Column("Phan_Nhom")] public string? Phan_Nhom { get; set; }
    [Column("Status")] public int? Status { get; set; }
    [Column("Link")] public string? Link { get; set; }
    [Column("Create_Date")] public DateTime? Create_Date { get; set; }
    [Column("Last_Index_Date")] public DateTime? Last_Index_Date { get; set; }
}

// ── TLog_Web ──────────────────────────────────────────────────────────────────

[Table("TLog_Web")]
public class TLogWeb
{
    [Key][Column("ID")] public long ID { get; set; }
    [Column("Log_Date")] public DateTime? Log_Date { get; set; }
    [Column("Domain")] public string? Domain { get; set; }
    [Column("IP")] public string? IP { get; set; }
    [Column("URL")] public string? URL { get; set; }
    [Column("Referer")] public string? Referer { get; set; }
    [Column("UserAgent")] public string? UserAgent { get; set; }
    [Column("CustomerID")] public int? CustomerID { get; set; }
    [Column("Link_Click")] public string? Link_Click { get; set; }
    [Column("Link_Source")] public string? Link_Source { get; set; }
}

// ── TBIZ_NotificationRead ─────────────────────────────────────────────────────

[Table("TBIZ_NotificationRead")]
public class TBizNotificationRead
{
    [Key][Column("ID")] public int ID { get; set; }
    [Column("UserID")] public int UserID { get; set; }
    [Column("NotifKey")] public string NotifKey { get; set; } = string.Empty;
    [Column("ReadAt")] public DateTime? ReadAt { get; set; }
}

// ── TDataForSEO_Keyword_RankHistory ──────────────────────────────────────────
[Table("TDataForSEO_Keyword_RankHistory")]
public class TDataForSeoKeywordRankHistory
{
    [Key]
    [Column("ID")]
    public int ID { get; set; }

    [Column("ExternalID")]
    public int ExternalID { get; set; }

    [Column("SEO_ID")]
    public int? SEO_ID { get; set; }

    [Column("Rank")]
    public int? Rank { get; set; }

    [Column("BestUrl")]
    public string? BestUrl { get; set; }

    [Column("Source")]
    public string? Source { get; set; }

    [Column("ChangedAt")]
    public DateTime? ChangedAt { get; set; }

    [Column("ChangedBy")]
    public int? ChangedBy { get; set; }

    [Column("TaskId")]
    public string? TaskId { get; set; }
}

