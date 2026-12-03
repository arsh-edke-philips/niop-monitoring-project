using System.Text.Json;

namespace NIOP_Monitoring.Models;

internal static class LineageJson
{
    public static IReadOnlyList<string> Parse(string? json) =>
        JsonSerializer.Deserialize<List<string>>(json ?? throw new JsonException("Missing lineage list."))
        ?? throw new JsonException("Invalid lineage list.");
}
