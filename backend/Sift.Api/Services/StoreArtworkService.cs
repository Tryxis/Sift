using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Sift.Api.Data;
using Sift.Api.Exceptions;
using Sift.Api.Integrations.Steam;
using Sift.Api.Services.Interfaces;

namespace Sift.Api.Services;

/// <summary>
/// Stores each owned app's real artwork file names from IStoreBrowseService. Steam now keeps most
/// art under hashed folders (e.g. "abc123/library_capsule.jpg"), so the fixed CDN paths the library
/// used to build miss it and the cover shows blank. One call covers 50 apps, so a whole library is
/// done in a few calls; never-checked apps go first so a new sync gets its covers on the next run.
/// </summary>
public sealed class StoreArtworkService(
    AppDbContext db,
    ISteamApiClient steamApiClient,
    TimeProvider timeProvider,
    ILogger<StoreArtworkService> logger) : IStoreArtworkService
{
    private const int BatchSize = 50;
    /// <summary>Cheap enough to cover a large library in one run (40 calls).</summary>
    private const int MaxAppsPerRun = 2000;
    /// <summary>Valve swaps art now and then (sales, updates); a month keeps it current without churn.</summary>
    private const int RefreshAfterDays = 30;
    private const int DelayBetweenCallsMilliseconds = 500;

    public async Task<int> RefreshStaleAsync(CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var cutoff = now.AddDays(-RefreshAfterDays);
        var ownedAppIds = db.OwnedGames.Select(g => g.AppId).Distinct();

        var appIds = await db.Apps
            .Where(a => ownedAppIds.Contains(a.AppId))
            .Where(a => a.AssetsCheckedUtc == null || a.AssetsCheckedUtc < cutoff)
            .OrderBy(a => a.AssetsCheckedUtc != null)
            .ThenBy(a => a.AssetsCheckedUtc)
            .ThenBy(a => a.AppId)
            .Select(a => a.AppId)
            .Take(MaxAppsPerRun)
            .ToListAsync(cancellationToken);

        var checkedCount = 0;
        foreach (var batch in appIds.Chunk(BatchSize))
        {
            try
            {
                var items = await steamApiClient.GetStoreItemsAsync(batch, cancellationToken);
                var assets = items
                    .Where(item => item.Success == 1 && item.Assets is not null)
                    .GroupBy(item => item.AppId > 0 ? item.AppId : item.Id)
                    .ToDictionary(group => group.Key, group => group.First().Assets!);

                var apps = await db.Apps.Where(a => batch.Contains(a.AppId)).ToListAsync(cancellationToken);
                foreach (var app in apps)
                {
                    // Apps Steam doesn't return (delisted, region-locked) are still marked checked, so they
                    // back off for a month instead of heading the queue forever; any art found before stays.
                    if (assets.TryGetValue(app.AppId, out var found) && !string.IsNullOrWhiteSpace(found.AssetUrlFormat))
                    {
                        app.AssetUrlFormat = Trim(found.AssetUrlFormat);
                        app.HeaderAsset = Trim(found.Header);
                        app.CapsuleAsset = Trim(found.LibraryCapsule);
                        app.HeroAsset = Trim(found.LibraryHero);
                    }
                    app.AssetsCheckedUtc = now;
                }

                await db.SaveChangesAsync(cancellationToken);
                checkedCount += apps.Count;
            }
            catch (Exception ex) when (ex is SteamApiException or HttpRequestException or JsonException
                                       || (ex is TaskCanceledException && !cancellationToken.IsCancellationRequested))
            {
                logger.LogWarning(ex, "Steam store artwork lookup failed; stopping until the next run");
                break;
            }

            await Task.Delay(DelayBetweenCallsMilliseconds, cancellationToken);
        }

        return checkedCount;
    }

    /// <summary>Blank becomes null; anything longer than the column allows is dropped rather than cut into a broken path.</summary>
    private static string? Trim(string? value) =>
        string.IsNullOrWhiteSpace(value) || value.Length > 256 ? null : value.Trim();
}
