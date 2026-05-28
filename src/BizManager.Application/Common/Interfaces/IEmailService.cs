namespace BizManager.Application.Common.Interfaces;

public interface IEmailService
{
    Task SendAsync(string to, string subject, string htmlBody);
    Task SendAsync(string to, string subject, string htmlBody, IReadOnlyList<EmailAttachment> attachments);
}

public sealed record EmailAttachment(string FileName, string ContentType, byte[] Content);
