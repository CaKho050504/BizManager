param(
    [string]$ConnectionString = "Server=LAPTOP-K91T0OHE\SQLEXPRESS01;Database=AppClean;Trusted_Connection=True;TrustServerCertificate=True;",
    [switch]$Apply
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Data
Add-Type -TypeDefinition @"
using System;
using System.Text;

public static class VietnameseMojibakeRepairAll
{
    private static readonly Encoding Win1252 = Encoding.GetEncoding(1252);
    private static readonly Encoding Win1258 = Encoding.GetEncoding(1258);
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
                end++;

            var run = text.Substring(i, end - i);
            string decoded;
            if (TryDecode(run, out decoded) && Score(decoded) < Score(run))
                output.Append(decoded);
            else
                output.Append(run);

            i = end;
        }

        return output.ToString();
    }

    private static bool IsStart(string text, int index)
    {
        var c = text[index];
        if (c == '\u00c3' || c == '\u00c4' || c == '\u00c5' || c == '\u00c6' || c == '\u0102')
            return true;

        if (c == '\u00e1' && index + 1 < text.Length)
            return text[index + 1] == '\u00ba' || text[index + 1] == '\u00bb';

        return false;
    }

    private static bool IsMojibakeByteChar(char c)
    {
        if (c >= '\u0080' && c <= '\u00ff') return true;

        return c == '\u0102' || c == '\u20ac' || c == '\u201a' || c == '\u0192' || c == '\u201e' ||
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

        string best = run;
        var bestScore = Score(run);
        if (TryDecodeWith(Win1252, run, ref best, ref bestScore) ||
            TryDecodeWith(Win1258, run, ref best, ref bestScore))
        {
            decoded = best;
            return decoded != run;
        }

        return false;
    }

    private static bool TryDecodeWith(Encoding sourceEncoding, string run, ref string best, ref int bestScore)
    {
        try
        {
            var bytes = sourceEncoding.GetBytes(run);
            var candidate = Utf8.GetString(bytes);
            var candidateScore = Score(candidate);
            if (!candidate.Contains("\ufffd") && candidate != run && candidateScore < bestScore)
            {
                best = candidate;
                bestScore = candidateScore;
                return true;
            }
        }
        catch
        {
        }

        return false;
    }

    private static int Score(string text)
    {
        var score = 0;
        foreach (var c in text)
        {
            if (c == '\u00c3' || c == '\u00c4' || c == '\u00c5' || c == '\u00c6' || c == '\u0102' ||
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

$tableConfigs = @(
    @{
        Table = "TCustomer"
        Key = "CustomerID"
        Columns = @(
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
            "BankOwner",
            "Login_UserName"
        )
    },
    @{
        Table = "TContract"
        Key = "ContractID"
        Columns = @(
            "ContractCode",
            "Note",
            "Domain"
        )
    }
)

function Get-ExistingColumns($connection, [string]$tableName) {
    $cmd = $connection.CreateCommand()
    $cmd.CommandText = @"
SELECT [name]
FROM sys.columns
WHERE [object_id] = OBJECT_ID(N'dbo.$tableName');
"@

    $columns = @{}
    $reader = $cmd.ExecuteReader()
    try {
        while ($reader.Read()) {
            $columns[[string]$reader["name"]] = $true
        }
    } finally {
        $reader.Close()
    }

    return $columns
}

function Repair-Table($connection, [hashtable]$config, [bool]$apply) {
    $tableName = [string]$config.Table
    $keyColumn = [string]$config.Key
    $candidateColumns = @($config.Columns)

    $existing = Get-ExistingColumns $connection $tableName
    if (-not $existing.ContainsKey($keyColumn)) {
        Write-Host "Skip dbo.${tableName}: key column [$keyColumn] not found."
        return
    }

    $columns = @($candidateColumns | Where-Object { $existing.ContainsKey($_) })
    if ($columns.Count -eq 0) {
        Write-Host "Skip dbo.${tableName}: no configured text columns found."
        return
    }

    if ($apply) {
        $backupName = "${tableName}_FontBackup_" + (Get-Date -Format "yyyyMMdd_HHmmss")
        $backup = $connection.CreateCommand()
        $backup.CommandText = "SELECT * INTO dbo.[$backupName] FROM dbo.[$tableName];"
        $backup.ExecuteNonQuery() | Out-Null
        Write-Host "Backup created: dbo.$backupName"
    }

    $quotedColumns = @($columns | ForEach-Object { "[$_]" }) -join ', '
    $select = $connection.CreateCommand()
    $select.CommandText = "SELECT [$keyColumn], $quotedColumns FROM dbo.[$tableName];"

    $table = [System.Data.DataTable]::new()
    $adapter = [System.Data.SqlClient.SqlDataAdapter]::new($select)
    $adapter.Fill($table) | Out-Null

    $changed = 0
    foreach ($row in $table.Rows) {
        $sets = @()
        $params = @()

        foreach ($column in $columns) {
            $old = $row[$column]
            $new = [VietnameseMojibakeRepairAll]::Repair($old)
            if ($null -ne $new -and $new -ne [string]$old) {
                $sets += "[$column] = @$column"
                $params += @{ Name = "@$column"; Value = $new }
            }
        }

        if ($sets.Count -eq 0) { continue }
        $changed++

        if (-not $apply -and $changed -le 10) {
            Write-Host "dbo.$tableName $keyColumn=$($row[$keyColumn])"
            foreach ($column in $columns) {
                $old = $row[$column]
                $new = [VietnameseMojibakeRepairAll]::Repair($old)
                if ($null -ne $new -and $new -ne [string]$old) {
                    Write-Host "  $column"
                    Write-Host "    old: $old"
                    Write-Host "    new: $new"
                }
            }
        }

        if ($apply) {
            $update = $connection.CreateCommand()
            $update.CommandText = "UPDATE dbo.[$tableName] SET $($sets -join ', ') WHERE [$keyColumn] = @KeyValue;"
            $update.Parameters.AddWithValue("@KeyValue", $row[$keyColumn]) | Out-Null
            foreach ($param in $params) {
                $update.Parameters.AddWithValue($param.Name, $param.Value) | Out-Null
            }
            $update.ExecuteNonQuery() | Out-Null
        }
    }

    Write-Host "dbo.$tableName rows with text changes: $changed"
}

$cn = [System.Data.SqlClient.SqlConnection]::new($ConnectionString)
$cn.Open()

try {
    if (-not $Apply) {
        Write-Host "Preview mode. Add -Apply to update AppClean data."
    }

    foreach ($config in $tableConfigs) {
        Repair-Table $cn $config ([bool]$Apply)
    }

    if (-not $Apply) {
        Write-Host "No data was updated. Run again with -Apply after checking the preview."
    }
} finally {
    $cn.Close()
}
