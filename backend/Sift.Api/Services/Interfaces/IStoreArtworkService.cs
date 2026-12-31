namespace Sift.Api.Services.Interfaces;

public interface IStoreArtworkService
{
    /// <summary>Looks up store artwork for owned apps never checked or checked too long ago. Returns how many apps were checked.</summary>
    Task<int> RefreshStaleAsync(CancellationToken cancellationToken);
}
