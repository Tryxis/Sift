using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Sift.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddStoreArtwork : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "AssetUrlFormat",
                table: "steam_apps",
                type: "character varying(256)",
                maxLength: 256,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "AssetsCheckedUtc",
                table: "steam_apps",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CapsuleAsset",
                table: "steam_apps",
                type: "character varying(256)",
                maxLength: 256,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "HeaderAsset",
                table: "steam_apps",
                type: "character varying(256)",
                maxLength: 256,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "HeroAsset",
                table: "steam_apps",
                type: "character varying(256)",
                maxLength: 256,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AssetUrlFormat",
                table: "steam_apps");

            migrationBuilder.DropColumn(
                name: "AssetsCheckedUtc",
                table: "steam_apps");

            migrationBuilder.DropColumn(
                name: "CapsuleAsset",
                table: "steam_apps");

            migrationBuilder.DropColumn(
                name: "HeaderAsset",
                table: "steam_apps");

            migrationBuilder.DropColumn(
                name: "HeroAsset",
                table: "steam_apps");
        }
    }
}
