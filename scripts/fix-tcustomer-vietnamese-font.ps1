param(
    [string]$ConnectionString = "Server=LAPTOP-K91T0OHE\SQLEXPRESS01;Database=AppClean;Trusted_Connection=True;TrustServerCertificate=True;",
    [switch]$Apply
)

Add-Type -AssemblyName System.Data
Add-Type -TypeDefinition @"
using System;
using System.Text;

public static class VietnameseMojibakeRepair
{
    private static readonly Encoding Win1252 = Encoding.GetEncoding(1252);
    private static readonly Encoding Utf8 = new UTF8Encoding(false, true);

    public static string Repair(object value)
    {
        if (value == null || value is DBNull) return null;

        var text = value.ToString();
        if (string.IsNullOrEmpty(text)) return text;

        var output = new StringBuilder(text.Length);
        for (var i = 0; i < text.Length;)
        {
            if (!IsStart(text, i))
            {
                output.Append(text[i]);
                i++;
                continue;
            }

            var end = i + 1;
            while (end < text.Length && IsMojibakeByteChar(text[end]))
            {
                end++;
            }

            var run = text.Substring(i, end - i);
            if (TryDecode(run, out var decoded) && Score(decoded) < Score(run))
            {
                output.Append(decoded);
            }
            else
            {
                output.Append(run);
            }

            i = end;
        }

        return output.ToString();
    }

    private static bool IsStart(string text, int index)
    {
        var c = text[index];
        if (c == '\u00c3' || c == '\u00c4' || c == '\u00c5' || c == '\u00c6')
            return true;

        // Vietnamese 3-byte UTF-8 sequences often become "a" acute + masculine/right guillemet.
        if (c == '\u00e1' && index + 1 < text.Length)
            return text[index + 1] == '\u00ba' || text[index + 1] == '\u00bb';

        return false;
    }

    private static bool IsMojibakeByteChar(char c)
    {
        if (c >= '\u0080' && c <= '\u00ff') return true;

        // Windows-1252 printable characters for bytes 0x80-0x9f.
        return c == '\u20ac' || c == '\u201a' || c == '\u0192' || c == '\u201e' ||
               c == '\u2026' || c == '\u2020' || c == '\u2021' || c == '\u02c6' ||
               c == '\u2030' || c == '\u0160' || c == '\u2039' || c == '\u0152' ||
               c == '\u017d' || c == '\u2018' || c == '\u2019' || c == '\u201c' ||
               c == '\u201d' || c == '\u2022' || c == '\u2013' || c == '\u2014' ||
               c == '\u02dc' || c == '\u2122' || c == '\u0161' || c == '\u203a' ||
               c == '\u0153' || c == '\u017e' || c == '\u0178';
    }

    private static bool TryDecode(string run, out string decoded)
    {
        decoded = run;
        try
        {
            var bytes = Win1252.GetBytes(run);
            decoded = Utf8.GetString(bytes);
            return !decoded.Contains("\ufffd") && decoded != run;
        }
        catch
        {
            return false;
        }
    }

    private static int Score(string text)
    {
        var score = 0;
        foreach (var c in text)
        {
            if (c == '\u00c3' || c == '\u00c4' || c == '\u00c5' || c == '\u00c6' ||
                c == '\u00ba' || c == '\u00bb' || c == '\u20ac' || c == '\u2122' ||
                c == '\u2013' || c == '\u2014')
            {
                score++;
            }
        }

        return score;
    }
}
"@

$candidateColumns = @(
    "CustomerCode",
    "CustomerName",
    "Nguoi_Dai_Dien",
    "Address1",
    "Address2",
    "TaxCode",
    "ContactName",
    "ContactEmail",
    "ContactPhone",
    "CustomerSource",
    "Note",
    "Bank",
    "BankOwner"
)

$cn = [System.Data.SqlClient.SqlConnection]::new($ConnectionString)
$cn.Open()

try {
    $backupName = "TCustomer_FontBackup_" + (Get-Date -Format "yyyyMMdd_HHmmss")

    if ($Apply) {
        $backup = $cn.CreateCommand()
        $backup.CommandText = "SELECT * INTO dbo.$backupName FROM dbo.TCustomer;"
        $backup.ExecuteNonQuery() | Out-Null
        Write-Host "Backup created: dbo.$backupName"
    } else {
        Write-Host "Preview mode. Add -Apply to update dbo.TCustomer."
    }

    $columnCommand = $cn.CreateCommand()
    $columnCommand.CommandText = @"
SELECT [name]
FROM sys.columns
WHERE [object_id] = OBJECT_ID(N'dbo.TCustomer');
"@

    $existingColumns = @{}
    $columnReader = $columnCommand.ExecuteReader()
    while ($columnReader.Read()) {
        $existingColumns[[string]$columnReader["name"]] = $true
    }
    $columnReader.Close()

    $columns = $candidateColumns | Where-Object { $existingColumns.ContainsKey($_) }
    if ($columns.Count -eq 0) {
        throw "No repairable text columns were found in dbo.TCustomer."
    }

    $quotedColumns = @($columns | ForEach-Object { "[$_]" }) -join ', '
    $select = $cn.CreateCommand()
    $select.CommandText = "SELECT [CustomerID], $quotedColumns FROM dbo.TCustomer;"

    $table = [System.Data.DataTable]::new()
    $adapter = [System.Data.SqlClient.SqlDataAdapter]::new($select)
    $adapter.Fill($table) | Out-Null

    $changed = 0
    foreach ($row in $table.Rows) {
        $sets = @()
        $params = @()

        foreach ($column in $columns) {
            $old = $row[$column]
            $new = [VietnameseMojibakeRepair]::Repair($old)
            if ($null -ne $new -and $new -ne [string]$old) {
                $sets += "[$column] = @$column"
                $params += @{ Name = "@$column"; Value = $new }
            }
        }

        if ($sets.Count -eq 0) { continue }
        $changed++

        if (-not $Apply -and $changed -le 10) {
            Write-Host "CustomerID=$($row['CustomerID'])"
            foreach ($column in $columns) {
                $old = $row[$column]
                $new = [VietnameseMojibakeRepair]::Repair($old)
                if ($null -ne $new -and $new -ne [string]$old) {
                    Write-Host "  $column"
                    Write-Host "    old: $old"
                    Write-Host "    new: $new"
                }
            }
        }

        if ($Apply) {
            $update = $cn.CreateCommand()
            $update.CommandText = "UPDATE dbo.TCustomer SET $($sets -join ', ') WHERE [CustomerID] = @CustomerID;"
            $update.Parameters.AddWithValue("@CustomerID", $row["CustomerID"]) | Out-Null
            foreach ($param in $params) {
                $update.Parameters.AddWithValue($param.Name, $param.Value) | Out-Null
            }
            $update.ExecuteNonQuery() | Out-Null
        }
    }

    Write-Host "Rows with text changes: $changed"
    if (-not $Apply) {
        Write-Host "No data was updated. Run again with -Apply after checking the preview."
    }
} finally {
    $cn.Close()
}
