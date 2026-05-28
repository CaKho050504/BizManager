using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BizManager.Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddContractSignatureUrl : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "SignatureUrl",
                table: "Contracts",
                type: "nvarchar(max)",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "SignatureUrl",
                table: "Contracts");
        }
    }
}
