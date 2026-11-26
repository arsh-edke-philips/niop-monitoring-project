namespace NIOP_Monitoring.Models;

public sealed record LineagePageRequest(string Search, long Offset, bool Exact)
{
    public const int PageSize = 25;
    public int FetchSize => PageSize + 1;
}

public sealed record LineagePage<T>(IReadOnlyList<T> Items, bool HasMore)
{
    public static LineagePage<T> From(IEnumerable<T> items)
    {
        var page = items.Take(LineagePageRequest.PageSize + 1).ToList();
        return new(page.Take(LineagePageRequest.PageSize).ToList(), page.Count > LineagePageRequest.PageSize);
    }
}
