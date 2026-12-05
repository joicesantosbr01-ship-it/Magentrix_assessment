namespace SupportDashboard.Api.Infrastructure;

/// <summary>The person making the request. Every comment author and activity actor comes from here.</summary>
public interface ICurrentUser
{
    string Name { get; }
}

/// <summary>
/// There is no authentication in this assessment, so everyone is the same support manager.
/// Swapping this registration for a claims-based implementation is all authentication would need here.
/// </summary>
public sealed class MockCurrentUser : ICurrentUser
{
    public string Name => "Alex Morgan";
}
