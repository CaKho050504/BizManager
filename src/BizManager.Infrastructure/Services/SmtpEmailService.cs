using System.Net;
using System.Net.Mail;
using BizManager.Application.Common.Interfaces;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace BizManager.Infrastructure.Services;

public class SmtpEmailService(IConfiguration config, ILogger<SmtpEmailService> logger) : IEmailService
{
    public Task SendAsync(string to, string subject, string htmlBody)
        => SendAsync(to, subject, htmlBody, []);

    public async Task SendAsync(string to, string subject, string htmlBody, IReadOnlyList<EmailAttachment> attachments)
    {
        var host     = config["Email:Host"]     ?? throw new InvalidOperationException("Email:Host not configured");
        var port     = int.Parse(config["Email:Port"] ?? "587");
        var user     = config["Email:User"]     ?? throw new InvalidOperationException("Email:User not configured");
        var password = config["Email:Password"] ?? throw new InvalidOperationException("Email:Password not configured");
        var from     = config["Email:From"]     ?? user;
        var fromName = config["Email:FromName"] ?? "BizManager";
        var enableSsl = bool.Parse(config["Email:EnableSsl"] ?? "true");

        using var smtp = new SmtpClient(host, port)
        {
            Credentials = new NetworkCredential(user, password),
            EnableSsl   = enableSsl,
        };

        using var mail = new MailMessage
        {
            From       = new MailAddress(from, fromName),
            Subject    = subject,
            Body       = htmlBody,
            IsBodyHtml = true,
        };
        mail.To.Add(to);

        foreach (var attachment in attachments)
        {
            var stream = new MemoryStream(attachment.Content);
            mail.Attachments.Add(new Attachment(stream, attachment.FileName, attachment.ContentType));
        }

        try
        {
            await smtp.SendMailAsync(mail);
            logger.LogInformation("Email sent to {To}: {Subject}", to, subject);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Failed to send email to {To}", to);
            throw;
        }
    }
}
