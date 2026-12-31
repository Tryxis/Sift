namespace Sift.Api.Domain.Entities;

/// <summary>
/// Game metadata shared across every profile that owns it. Future enrichment
/// (genres, tags, completion times, review scores) belongs here or in a table keyed by AppId.
/// </summary>
public class SteamApp
{
    public int AppId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? IconHash { get; set; }
    public DateTime LastUpdatedUtc { get; set; }

    // Store artwork, from IStoreBrowseService. Newer apps (and many older ones Valve has updated)
    // keep their art under hashed folders, so the fixed CDN paths 404 for them; these hold the real
    // file names. Null until the artwork step has looked the app up.

    /// <summary>e.g. "steam/apps/570/${FILENAME}?t=123", relative to the store asset CDN.</summary>
    public string? AssetUrlFormat { get; set; }
    public string? HeaderAsset { get; set; }
    /// <summary>The 600×900 portrait cover.</summary>
    public string? CapsuleAsset { get; set; }
    /// <summary>The wide banner behind the game in the Steam library.</summary>
    public string? HeroAsset { get; set; }
    public DateTime? AssetsCheckedUtc { get; set; }
}
