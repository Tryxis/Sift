using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Sift.Api.Configuration;
using Sift.Api.Data;
using Sift.Api.Domain.Entities;
using Sift.Api.Domain.Scoring;
using Sift.Api.Exceptions;
using Sift.Api.Integrations.Steam;
using Sift.Api.Services.Interfaces;

namespace Sift.Api.Services;

/// <summary>
/// Review totals from IStoreBrowseService/GetItems, 50 apps a call. The store's appreviews
/// endpoint used to serve this one app at a time, but since late 2026 it redirects every
/// request to the store front page, so it can no longer be used.
/// </summary>
public sealed class ReviewScoreService(
    AppDbContext db,
    ISteamApiClient steamApiClient,
    IOptions<ReviewScoreOptions> options,
    TimeProvider timeProvider,
    ILogger<ReviewScoreService> logger) : IReviewScoreService
{
    private const int BatchSize = 50;
    /// <summary>Batched calls are cheap, so even a very large library is covered in one run (100 calls).</summary>
    private const int MaxAppsPerRun = 5000;

    public async Task<int> RefreshStaleAsync(CancellationToken cancellationToken)
    {
        var settings = options.Value;
        if (!settings.Enabled)
        {
            return 0;
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var cutoff = now.AddDays(-settings.RefreshAfterDays);
        var ownedAppIds = db.OwnedGames.Select(g => g.AppId).Distinct();

        // Never-checked apps first, then the oldest.
        var appIds = await db.Apps
            .Where(a => ownedAppIds.Contains(a.AppId))
            .Where(a => !db.ReviewSummaries.Any(r => r.AppId == a.AppId && r.LastCheckedUtc > cutoff))
            .OrderBy(a => db.ReviewSummaries.Any(r => r.AppId == a.AppId))
            .ThenBy(a => db.ReviewSummaries.Where(r => r.AppId == a.AppId).Select(r => (DateTime?)r.LastCheckedUtc).FirstOrDefault())
            .ThenBy(a => a.AppId)
            .Select(a => a.AppId)
            .Take(MaxAppsPerRun)
            .ToListAsync(cancellationToken);

        var updated = 0;
        foreach (var batch in appIds.Chunk(BatchSize))
        {
            try
            {
                var items = await steamApiClient.GetStoreItemsAsync(batch, cancellationToken);
                var found = items
                    .Where(item => item.Success == 1 && item.Reviews?.SummaryFiltered is not null)
                    .GroupBy(item => item.AppId > 0 ? item.AppId : item.Id)
                    .ToDictionary(group => group.Key, group => group.First().Reviews!.SummaryFiltered!);

                var existing = await db.ReviewSummaries
                    .Where(r => batch.Contains(r.AppId))
                    .ToDictionaryAsync(r => r.AppId, cancellationToken);

                foreach (var appId in batch)
                {
                    if (!existing.TryGetValue(appId, out var summary))
                    {
                        summary = new SteamReviewSummary { AppId = appId, Rating = null };
                        db.ReviewSummaries.Add(summary);
                    }

                    // Apps Steam doesn't return (delisted, region-locked) are still marked checked so
                    // they back off like any other; counts found before are kept.
                    if (found.TryGetValue(appId, out var reviews) && reviews.ReviewCount is > 0 && reviews.PercentPositive is not null)
                    {
                        var total = reviews.ReviewCount.Value;
                        // Steam gives a whole-number percentage here, so the split is within 0.5% of the real one.
                        var positive = (int)Math.Round(total * Math.Clamp(reviews.PercentPositive.Value, 0, 100) / 100.0);
                        summary.TotalPositive = positive;
                        summary.TotalNegative = total - positive;
                        summary.Rating = SteamDbRating.Calculate(positive, total - positive);
                        updated++;
                    }
                    summary.LastCheckedUtc = now;
                }

                await db.SaveChangesAsync(cancellationToken);
            }
            catch (Exception ex) when (ex is SteamApiException or HttpRequestException or JsonException
                                       || (ex is TaskCanceledException && !cancellationToken.IsCancellationRequested))
            {
                logger.LogWarning(ex, "Steam review lookup failed; stopping until the next run");
                break;
            }

            await Task.Delay(settings.RequestDelayMilliseconds, cancellationToken);
        }

        return updated;
    }
}
