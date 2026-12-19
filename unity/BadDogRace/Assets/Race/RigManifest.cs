using System.Collections.Generic;

/// Maps catalog item IDs (src/progression/catalog.ts) to rider models, with placeholders for unmodeled items.
public static class RigManifest
{
    static readonly Dictionary<string, string> Prefix = new()
    {
        { "dog", "dog-" }, { "bike", "bike-" }, { "head", "head-" }, { "neck", "neck-" },
    };

    /// Returns the model name and whether it is a stand-in tinted with the item's color.
    /// Trails are effects, not models, and return no model.
    public static (string model, bool placeholder) Resolve(string slot, string id, HashSet<string> known)
    {
        if (string.IsNullOrEmpty(id) || !Prefix.TryGetValue(slot, out var prefix)) return (null, false);
        var model = prefix + id;
        if (known.Contains(model)) return (model, false);
        return (slot == "dog" ? "dog-terrier" : "placeholder-" + slot, true);
    }
}
